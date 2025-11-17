import 'dotenv/config'
import { createPublicClient, createWalletClient, http, getAddress, parseAbiItem, Hex, isAddress } from 'viem'
import { EventModel } from './db'
import { bsc, bscTestnet } from 'viem/chains'
import { privateKeyToAccount } from 'viem/accounts'
import { SubscriptionsABI, ERC20ABI } from './abi'
import { loadNetworks, getEvmChain } from '../../../config'

const APP_ENV = (process.env.APP_ENV as any) || 'testnet'
const APP_CHAIN = process.env.APP_CHAIN || 'bsc'
const net = loadNetworks(APP_ENV)
const evm = getEvmChain(net.chains, APP_CHAIN)

const RPC_URL = process.env.BSC_RPC_URL || evm.rpcUrls[0]
export const SUBSCRIPTIONS_ADDRESS = (process.env.SUBSCRIPTIONS_ADDRESS || evm.subscriptions.address || '0x0000000000000000000000000000000000000000') as Hex
export const USDT_ADDRESS = (process.env.USDT_ADDRESS || evm.tokens.USDT?.address || '0x0000000000000000000000000000000000000000') as Hex
export const MERCHANT_ADDRESS = (process.env.MERCHANT_ADDRESS || evm.merchant?.address || '0x0000000000000000000000000000000000000000') as Hex

const pk = process.env.KEEPER_PRIVATE_KEY as Hex
if (!pk) console.warn('WARN: KEEPER_PRIVATE_KEY not set')

const chainObj = evm.chainId === 56 ? bsc : bscTestnet

export const publicClient = createPublicClient({
  chain: chainObj,
  transport: http(RPC_URL),
})

export const walletClient = createWalletClient({
  chain: chainObj,
  transport: http(RPC_URL),
  account: pk ? privateKeyToAccount(pk) : undefined,
})

export async function readSub(payer: string) {
  return publicClient.readContract({
    abi: SubscriptionsABI,
    address: SUBSCRIPTIONS_ADDRESS,
    functionName: 'subs',
    args: [getAddress(payer)],
  })
}

export async function readAllowance(owner: string) {
  return publicClient.readContract({
    abi: ERC20ABI,
    address: USDT_ADDRESS,
    functionName: 'allowance',
    args: [getAddress(owner), SUBSCRIPTIONS_ADDRESS],
  })
}

export async function readBalance(owner: string) {
  return publicClient.readContract({
    abi: ERC20ABI,
    address: USDT_ADDRESS,
    functionName: 'balanceOf',
    args: [getAddress(owner)],
  })
}

export async function processNow(payer: string) {
  if (!walletClient.account) throw new Error('Keeper wallet not configured')
  const hash = await walletClient.writeContract({
    abi: SubscriptionsABI,
    address: SUBSCRIPTIONS_ADDRESS,
    functionName: 'process',
    args: [getAddress(payer)],
  })
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  return { hash, status: receipt.status }
}

export type SubscribedLog = {
  payer: `0x${string}`
  token: `0x${string}`
  merchant: `0x${string}`
  amount: bigint
  intervalSecs: bigint
  startAt: bigint
  blockNumber: bigint
}

const subscribedEvent = parseAbiItem(
  'event Subscribed(address indexed payer, address indexed token, address indexed merchant, uint256 amount, uint64 intervalSecs, uint64 startAt)'
)

export async function backfillSubscribers(fromBlock?: bigint, toBlock?: bigint) {
  // If contract address is not configured, skip backfill
  if ((SUBSCRIPTIONS_ADDRESS as string).toLowerCase() === '0x0000000000000000000000000000000000000000') {
    console.warn('[keeper] SUBSCRIPTIONS_ADDRESS not set; skipping backfill')
    return new Set<string>()
  }
  // Allow disabling/tuning backfill via env
  const parsePosInt = (v: string | undefined, d: number) => {
    const n = Number(v)
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : d
  }
  const backfillEnv = parsePosInt(process.env.BACKFILL_BLOCKS, 1000) // default smaller window
  const chunkEnv = parsePosInt(process.env.BACKFILL_CHUNK, 250) // default smaller chunk size
  const maxLimitErrors = parsePosInt(process.env.BACKFILL_LIMIT_ERRORS, 6)
  if (!Number.isFinite(backfillEnv) || backfillEnv <= 0) {
    console.warn('[keeper] BACKFILL_BLOCKS<=0; skipping backfill')
    return new Set<string>()
  }
  const current = await publicClient.getBlockNumber()
  const backfill = BigInt(backfillEnv)
  const from = fromBlock ?? (current > backfill ? current - backfill : 0n)
  const to = toBlock ?? current
  const addrs = new Set<string>()

  // Fetch logs in chunks to avoid RPC limits
  let start = from
  let step = BigInt(chunkEnv)
  let limitErrors = 0
  while (start <= to) {
    const end = start + step > to ? to : start + step
    try {
      const logs = await publicClient.getLogs({
        address: SUBSCRIPTIONS_ADDRESS,
        fromBlock: start,
        toBlock: end,
        event: subscribedEvent,
      })
      for (const log of logs) {
        const { payer } = log.args as any
        if (payer && isAddress(payer)) addrs.add(getAddress(payer))
      }
      start = end + 1n
      limitErrors = 0
    } catch (e: any) {
      const msg = (e?.shortMessage || e?.message || '').toLowerCase()
      // Reduce step on limit errors and retry
      if (msg.includes('limit') || msg.includes('exceed')) {
        limitErrors += 1
        if (limitErrors > maxLimitErrors) {
          console.warn('[keeper] disabling backfill due to repeated RPC limits. Consider smaller BACKFILL_BLOCKS or a dedicated RPC key.')
          break
        }
        if (step > 1n) {
          step = step / 2n
          if (step < 1n) step = 1n
          continue
        } else {
          // give up on this window
        }
      }
      console.warn(`[keeper] backfill error from ${start} to ${end}:`, e?.shortMessage || e?.message)
      // Skip this window to avoid stalling
      start = end + 1n
    }
  }
  return addrs
}

// Persist events to Mongo if configured
export function watchEventsAndPersist() {
  if (!SUBSCRIPTIONS_ADDRESS || (SUBSCRIPTIONS_ADDRESS as string).toLowerCase() === '0x0000000000000000000000000000000000000000') return () => {}
  const unwatchCharged = publicClient.watchContractEvent({
    address: SUBSCRIPTIONS_ADDRESS,
    abi: SubscriptionsABI,
    eventName: 'Charged',
    onLogs: async (logs) => {
      try {
        await EventModel.insertMany(
          logs.map((l) => {
            const a: any = l.args
            return {
              type: 'charged',
              payer: getAddress(a.payer),
              token: getAddress(a.token),
              amount: (a.amount as bigint).toString(),
              chargedAt: Number(a.chargedAt),
              nextCharge: Number(a.nextCharge),
              txHash: l.transactionHash,
            }
          }),
          { ordered: false }
        )
      } catch {}
    },
  })
  const unwatchFailed = publicClient.watchContractEvent({
    address: SUBSCRIPTIONS_ADDRESS,
    abi: SubscriptionsABI,
    eventName: 'ChargeFailed',
    onLogs: async (logs) => {
      try {
        await EventModel.insertMany(
          logs.map((l) => {
            const a: any = l.args
            return {
              type: 'failed',
              payer: getAddress(a.payer),
              token: getAddress(a.token),
              amount: (a.amount as bigint).toString(),
              failedAt: Number(a.failedAt),
              txHash: l.transactionHash,
            }
          }),
          { ordered: false }
        )
      } catch {}
    },
  })
  return () => { unwatchCharged(); unwatchFailed() }
}
