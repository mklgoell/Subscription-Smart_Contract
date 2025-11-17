import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import morgan from 'morgan'
import { z } from 'zod'
import { publicClient, readAllowance, readBalance, readSub, processNow, SUBSCRIPTIONS_ADDRESS, USDT_ADDRESS, MERCHANT_ADDRESS, watchEventsAndPersist } from './viem'
import { loadNetworks, getEvmChain } from '../../../config'
import { connectDb, Subscriber, EventModel, User } from './db'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { initSubscribers, startCron, addSubscriber } from './cron'

const app = express()
app.use(cors())
app.use(express.json())
app.use(morgan('dev'))

app.get('/health', async (_req, res) => {
  try {
    const chainId = await publicClient.getChainId()
    const env = (process.env.APP_ENV as any) || 'testnet'
    const chainKey = process.env.APP_CHAIN || 'bsc'
    const cfg = loadNetworks(env)
    const evm = getEvmChain(cfg.chains, chainKey)
    res.json({
      ok: true,
      env,
      chainKey,
      chainId,
      rpcUrl: (evm.rpcUrls && evm.rpcUrls[0]) || null,
      SUBSCRIPTIONS_ADDRESS,
      USDT_ADDRESS,
      MERCHANT_ADDRESS,
    })
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || 'health failed' })
  }
})

app.post('/auth/signup', async (req, res) => {
  try {
    const body = z.object({ email: z.string().email(), password: z.string().min(6) }).parse(req.body)
    const hash = await bcrypt.hash(body.password, 10)
    const doc = await User.create({ email: body.email.toLowerCase(), passwordHash: hash })
    const token = jwt.sign({ sub: String(doc._id), email: doc.email }, process.env.JWT_SECRET || 'dev', { expiresIn: '7d' })
    res.json({ ok: true, token, email: doc.email })
  } catch (e: any) {
    const msg = e?.code === 11000 ? 'Email already in use' : (e.message || 'Signup failed')
    res.status(400).json({ ok: false, error: msg })
  }
})

app.post('/auth/login', async (req, res) => {
  try {
    const body = z.object({ email: z.string().email(), password: z.string() }).parse(req.body)
    const doc = await User.findOne({ email: body.email.toLowerCase() })
    if (!doc) throw new Error('Invalid credentials')
    const ok = await bcrypt.compare(body.password, doc.passwordHash)
    if (!ok) throw new Error('Invalid credentials')
    const token = jwt.sign({ sub: String(doc._id), email: doc.email }, process.env.JWT_SECRET || 'dev', { expiresIn: '7d' })
    res.json({ ok: true, token, email: doc.email })
  } catch (e: any) {
    res.status(400).json({ ok: false, error: e.message || 'Login failed' })
  }
})

app.get('/health/payer/:address', async (req, res) => {
  try {
    const addr = z.string().regex(/^0x[a-fA-F0-9]{40}$/).parse(req.params.address)
    const [allowance, balance, subRaw] = await Promise.all([
      readAllowance(addr),
      readBalance(addr),
      readSub(addr)
    ])
    const sub = {
      payer: subRaw[0] as string,
      token: subRaw[1] as string,
      merchant: subRaw[2] as string,
      amount: (subRaw[3] as bigint)?.toString?.() || '0',
      interval: Number(subRaw[4] as bigint),
      nextCharge: Number(subRaw[5] as bigint),
      active: Boolean(subRaw[6]),
    }
    res.json({ ok: true, allowance: allowance.toString(), balance: balance.toString(), sub })
  } catch (e) {
    res.status(400).json({ ok: false, error: (e as Error).message })
  }
})

app.post('/process/:address', async (req, res) => {
  try {
    const addr = z.string().regex(/^0x[a-fA-F0-9]{40}$/).parse(req.params.address)
    const result = await processNow(addr)
    // Best-effort DB upsert of charged event (in case chain watcher is delayed)
    try {
      if (result.hash) {
        const receipt = await publicClient.getTransactionReceipt({ hash: result.hash })
        const block = await publicClient.getBlock({ blockNumber: receipt.blockNumber })
        const sub = await readSub(addr)
        await EventModel.updateOne(
          { txHash: result.hash },
          {
            $setOnInsert: {
              type: 'charged',
              payer: String(addr).toLowerCase(),
              token: String(sub[1]).toLowerCase(),
              amount: (sub[3] as bigint).toString(),
              chargedAt: Number(block.timestamp),
              nextCharge: Number(sub[5] as bigint),
              txHash: result.hash,
              createdAt: new Date(),
            },
          },
          { upsert: true }
        )
      }
    } catch {}
    res.json({ ok: true, ...result })
  } catch (e) {
    res.status(400).json({ ok: false, error: (e as Error).message })
  }
})

app.post('/register/:address', async (req, res) => {
  try {
    const addr = z.string().regex(/^0x[a-fA-F0-9]{40}$/).parse(req.params.address)
    addSubscriber(addr)
    try { await Subscriber.updateOne({ payer: addr.toLowerCase() }, { $set: { payer: addr.toLowerCase() }}, { upsert: true }) } catch {}
    res.json({ ok: true, registered: addr })
  } catch (e) {
    res.status(400).json({ ok: false, error: (e as Error).message })
  }
})

app.get('/events/payer/:address', async (req, res) => {
  try {
    const addr = z.string().regex(/^0x[a-fA-F0-9]{40}$/).parse(req.params.address).toLowerCase()
    const limit = Math.max(1, Math.min(parseInt((req.query.limit as string) || '100'), 500))
    // Optional range filter: last=24h|7d|all
    const last = (req.query.last as string) || 'all'
    let gte: Date | undefined
    if (last === '24h') gte = new Date(Date.now() - 24 * 60 * 60 * 1000)
    if (last === '7d') gte = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    const query: any = { payer: addr }
    if (gte) query.createdAt = { $gte: gte }
    const docs = await EventModel.find(query).sort({ createdAt: -1 }).limit(limit).lean()
    res.json({ ok: true, events: docs })
  } catch (e) {
    res.status(400).json({ ok: false, error: (e as Error).message })
  }
})

// Admin: list registered subscribers with pagination
app.get('/admin/subscribers', async (req, res) => {
  try {
    const page = Math.max(1, parseInt((req.query.page as string) || '1'))
    const limit = Math.max(1, Math.min(parseInt((req.query.limit as string) || '50'), 200))
    const skip = (page - 1) * limit
    const [total, rows] = await Promise.all([
      Subscriber.countDocuments({}),
      Subscriber.find({}).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ])
    res.json({ ok: true, total, page, limit, data: rows })
  } catch (e) {
    res.status(400).json({ ok: false, error: (e as Error).message })
  }
})

const port = Number(process.env.PORT || 3001)

app.listen(port, async () => {
  console.log(`Keeper API listening on :${port}`)
  await connectDb()
  await initSubscribers()
  const unwatch = watchEventsAndPersist()
  // Also watch Subscribed to auto-register new payers
  const unwatchSubscribed = publicClient.watchContractEvent({
    address: SUBSCRIPTIONS_ADDRESS,
    abi: [
      { anonymous: false, inputs: [
        { indexed: true, internalType: 'address', name: 'payer', type: 'address' },
        { indexed: true, internalType: 'address', name: 'token', type: 'address' },
        { indexed: true, internalType: 'address', name: 'merchant', type: 'address' },
        { indexed: false, internalType: 'uint256', name: 'amount', type: 'uint256' },
        { indexed: false, internalType: 'uint64', name: 'intervalSecs', type: 'uint64' },
        { indexed: false, internalType: 'uint64', name: 'startAt', type: 'uint64' },
      ], name: 'Subscribed', type: 'event' }
    ],
    eventName: 'Subscribed',
    onLogs: async (logs) => {
      try {
        for (const l of logs) {
          const a: any = l.args
          if (a?.payer) {
            addSubscriber(String(a.payer))
            try { await Subscriber.updateOne({ payer: String(a.payer).toLowerCase() }, { $set: { payer: String(a.payer).toLowerCase() }}, { upsert: true }) } catch {}
            // persist subscribed event
            try {
              await EventModel.create({
                type: 'subscribed',
                payer: String(a.payer).toLowerCase(),
                token: String(a.token).toLowerCase(),
                amount: (a.amount as bigint).toString(),
                intervalSecs: Number(a.intervalSecs),
                startAt: Number(a.startAt),
                txHash: l.transactionHash,
              })
            } catch {}
          }
        }
      } catch (e) {
        console.warn('[keeper] Subscribed watcher error:', (e as Error).message)
      }
    }
  })
  startCron()
})
