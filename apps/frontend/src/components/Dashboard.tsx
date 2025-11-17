"use client"
import { useAccount, useReadContract, useWriteContract } from 'wagmi'
import { SubscriptionsABI, ERC20ABI } from '../lib/abi'
import { KEEPER_API_URL, SUBSCRIPTIONS_ADDRESS, USDT_ADDRESS } from '../lib/config'
import { useEffect, useMemo, useRef, useState } from 'react'
import { formatUnits } from 'viem'

export default function Dashboard() {
  const { address } = useAccount()
  const [apiSubs, setApiSubs] = useState<string | null>(null)
  const [apiUsdt, setApiUsdt] = useState<string | null>(null)
  useEffect(() => {
    fetch(`${KEEPER_API_URL}/health`).then(r=>r.json()).then(j=>{
      if (j && j.SUBSCRIPTIONS_ADDRESS) setApiSubs(j.SUBSCRIPTIONS_ADDRESS)
      if (j && j.USDT_ADDRESS) setApiUsdt(j.USDT_ADDRESS)
    }).catch(()=>{})
  }, [])
  const resolvedSUBS = (apiSubs || SUBSCRIPTIONS_ADDRESS) as `0x${string}`
  const resolvedUSDT = (apiUsdt || USDT_ADDRESS) as `0x${string}`

  // Health from keeper (active + nextCharge)
  const [active, setActive] = useState<boolean>(false)
  const [nextCharge, setNextCharge] = useState<number>(0)
  const [healthPoll, setHealthPoll] = useState(5000)
  useEffect(() => {
    let timer: any
    let cancelled = false
    async function tick() {
      if (!address) return
      try {
        const resp = await fetch(`${KEEPER_API_URL}/health/payer/${address}`)
        const json = await resp.json()
        if (json?.ok && json.sub) {
          setActive(Boolean(json.sub.active))
          setNextCharge(Number(json.sub.nextCharge || 0))
        }
        setHealthPoll(5000)
      } catch {
        setHealthPoll((p) => Math.min(p * 2, 60000))
      } finally {
        timer = setTimeout(tick, healthPoll)
      }
    }
    tick()
    return () => { cancelled = true; if (timer) clearTimeout(timer) }
  }, [address, KEEPER_API_URL, healthPoll])
  const { data: usdtDecimals } = useReadContract({
    address: resolvedUSDT,
    abi: ERC20ABI,
    functionName: 'decimals',
  })
  const { writeContract, data: hash, isPending } = useWriteContract()
  const [loading, setLoading] = useState(false)
  const overdue = active && nextCharge > 0 && Math.floor(Date.now()/1000) >= nextCharge

  // Fetch events from keeper to reduce RPC calls
  type EventDoc = { type: 'charged'|'failed'; amount: string; chargedAt?: number; nextCharge?: number; failedAt?: number; txHash: `0x${string}`; createdAt: string }
  const [events, setEvents] = useState<EventDoc[]>([])
  const [range, setRange] = useState<'24h'|'7d'|'all'>('24h')
  const [pollMs, setPollMs] = useState(5000)
  const backoffRef = useRef(5000)
  useEffect(() => {
    let timer: any
    let cancelled = false
    async function tick() {
      if (!address) return
      try {
        const url = `${KEEPER_API_URL}/events/payer/${address}?limit=500&last=${range}`
        const resp = await fetch(url)
        const json = await resp.json()
        if (!cancelled && json?.ok) {
          setEvents(json.events || [])
          backoffRef.current = 5000
        }
      } catch (e) {
        // exponential backoff on error
        backoffRef.current = Math.min(backoffRef.current * 2, 60000)
      } finally {
        timer = setTimeout(tick, backoffRef.current)
      }
    }
    tick()
    return () => { cancelled = true; if (timer) clearTimeout(timer) }
  }, [address, range])

  const charges = useMemo(() => events.filter(e => e.type === 'charged'), [events])
  const fails = useMemo(() => events.filter(e => e.type === 'failed'), [events])
  const totals = useMemo(() => {
    const sum = charges.reduce((acc, e) => acc + BigInt(e.amount), 0n)
    return {
      count: charges.length,
      failed: fails.length,
      sum,
    }
  }, [charges, fails])

  const onProcessNow = async () => {
    if (!address) return
    setLoading(true)
    try {
      const resp = await fetch(`${KEEPER_API_URL}/process/${address}`, { method: 'POST' })
      const json = await resp.json()
      // refresh health and events shortly after
      setTimeout(() => {
        setHealthPoll(1000)
      }, 1500)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const onCancel = () => {
    writeContract({ address: resolvedSUBS, abi: SubscriptionsABI, functionName: 'cancel' })
      .then(() => setTimeout(() => refetch(), 3000))
      .catch(() => {})
  }

  return (
    <div className="space-y-3">
      <div className="font-medium">Dashboard</div>
      {!address ? (
        <div>Connect your wallet</div>
      ) : (
        <>
          <div>Active: {String(active)}</div>
          <div>Next Charge: {nextCharge ? new Date(nextCharge * 1000).toLocaleString() : '-'}</div>
          {overdue ? (
            <div className="flex gap-2 items-center">
              <div className="text-amber-300 text-sm">Overdue — you can process manually.</div>
              <button onClick={onProcessNow} disabled={!address || loading} className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded disabled:opacity-50">{loading ? 'Processing...' : 'Process now (test)'}</button>
              <button onClick={onCancel} disabled={!address || isPending} className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded disabled:opacity-50">{isPending ? 'Cancelling...' : 'Cancel'}</button>
            </div>
          ) : (
            <div className="flex gap-2">
              <button onClick={onProcessNow} disabled className="px-3 py-2 bg-indigo-600 text-white rounded opacity-40 cursor-not-allowed">Process now (test)</button>
              <button onClick={onCancel} disabled={!address || isPending} className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded disabled:opacity-50">{isPending ? 'Cancelling...' : 'Cancel'}</button>
            </div>
          )}
          <div className="flex items-center gap-3 text-sm text-white/80">
            <div className="font-medium">Totals:</div>
            <div>{totals.count} charges</div>
            <div>{formatUnits(totals.sum, Number(usdtDecimals ?? 6))} USDT</div>
            <div className="text-rose-700">{totals.failed} failed</div>
            <div className="ml-auto">
              <label className="mr-2">Range</label>
              <select value={range} onChange={e=>setRange(e.target.value as any)} className="border border-white/30 bg-white/10 rounded px-2 py-1">
                <option value="24h">Last 24h</option>
                <option value="7d">Last 7d</option>
                <option value="all">All</option>
              </select>
            </div>
          </div>
          {hash && <a target="_blank" className="text-blue-700 underline" href={`https://testnet.bscscan.com/tx/${hash}`}>Tx: {hash.slice(0,10)}...</a>}

          {/* Tables showing processed transactions automatically */}
          <div className="mt-6 space-y-6">
            <div>
              <div className="font-semibold mb-2">Charge History</div>
              <div className="overflow-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="text-left text-white/70">
                      <th className="py-1 pr-4">When</th>
                      <th className="py-1 pr-4">Amount</th>
                      <th className="py-1 pr-4">Next Charge</th>
                      <th className="py-1">Txn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {charges.length === 0 ? (
                      <tr><td colSpan={4} className="py-2 text-white/60">No charges yet.</td></tr>
                    ) : (
                      charges.map((c: any, i: number) => (
                        <tr key={`${c.hash}-${i}`} className="border-t border-white/10">
                          <td className="py-2 pr-4">{c.chargedAt ? new Date(c.chargedAt * 1000).toLocaleString() : new Date(c.createdAt).toLocaleString()}</td>
                          <td className="py-2 pr-4 tabular-nums">{formatUnits(BigInt(c.amount), Number(usdtDecimals ?? 6))} USDT</td>
                          <td className="py-2 pr-4">{c.nextCharge ? new Date(c.nextCharge * 1000).toLocaleString() : '-'}</td>
                          <td className="py-2">
                            <a className="text-blue-300 underline" target="_blank" href={`https://testnet.bscscan.com/tx/${c.txHash}`}>view</a>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {fails.length > 0 && (
              <div>
                <div className="font-semibold mb-2">Failed Charges</div>
                <div className="overflow-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="text-left text-white/70">
                        <th className="py-1 pr-4">When</th>
                        <th className="py-1 pr-4">Amount</th>
                        <th className="py-1">Txn</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fails.map((f: any, i: number) => (
                        <tr key={`${f.hash}-${i}`} className="border-t border-white/10 text-rose-400">
                          <td className="py-2 pr-4">{f.failedAt ? new Date(f.failedAt * 1000).toLocaleString() : new Date(f.createdAt).toLocaleString()}</td>
                          <td className="py-2 pr-4 tabular-nums">{formatUnits(BigInt(f.amount), Number(usdtDecimals ?? 6))} USDT</td>
                          <td className="py-2">
                            <a className="text-blue-300 underline" target="_blank" href={`https://testnet.bscscan.com/tx/${f.txHash}`}>view</a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
