import cron from 'node-cron'
import { readSub, processNow, backfillSubscribers } from './viem'
import { Subscriber } from './db'

const subscribers = new Set<string>()
type RetryState = { attempts: number; nextAttemptAt: number }
const retryMap = new Map<string, RetryState>()

export async function initSubscribers() {
  try {
    const set = await backfillSubscribers()
    set.forEach((a) => subscribers.add(a))
    console.log(`Backfilled subscribers: ${subscribers.size}`)
  } catch (e) {
    console.warn('[cron] backfill failed:', (e as Error).message)
  }
}

export function addSubscriber(addr: string) {
  subscribers.add(addr)
}

export function startCron() {
  // every minute
  cron.schedule('* * * * *', async () => {
    const now = Math.floor(Date.now() / 1000)
    // Merge in-memory set with DB subscribers for robustness
    let addrs: string[] = Array.from(subscribers)
    try {
      const docs = await Subscriber.find({}, { payer: 1, _id: 0 }).lean()
      for (const d of docs) {
        if (typeof d.payer === 'string') addrs.push(d.payer)
      }
    } catch {}
    // de-dup
    addrs = Array.from(new Set(addrs))

    for (const addr of addrs) {
      try {
        const sub = await readSub(addr)
        const active = sub[6] as boolean
        const nextCharge = Number(sub[5])
        if (!active) { retryMap.delete(addr); continue }
        if (now < nextCharge) { continue }

        // Exponential backoff check
        const st = retryMap.get(addr)
        if (st && now < st.nextAttemptAt) {
          continue
        }

        console.log(`[cron] processing due: ${addr}`)
        await processNow(addr)
        // success: reset retry state
        retryMap.delete(addr)
      } catch (e) {
        const msg = (e as Error)?.message || 'unknown'
        console.error(`[cron] error for ${addr}:`, msg)
        const prev = retryMap.get(addr) || { attempts: 0, nextAttemptAt: 0 }
        const attempts = Math.min(prev.attempts + 1, 10)
        // backoff: 2^attempts minutes, capped at 60 minutes
        const delaySecs = Math.min(2 ** attempts * 60, 3600)
        retryMap.set(addr, { attempts, nextAttemptAt: Math.floor(Date.now() / 1000) + delaySecs })
      }
    }
  })
}
