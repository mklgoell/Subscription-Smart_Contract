"use client"
import { useAccount, usePublicClient, useReadContract, useWriteContract } from 'wagmi'
import { SubscriptionsABI, ERC20ABI } from '../lib/abi'
import { SUBSCRIPTIONS_ADDRESS, USDT_ADDRESS, KEEPER_API_URL } from '../lib/config'
import { useEffect, useState } from 'react'
import { parseUnits } from 'viem'

export default function Subscribe({ onSuccess }: { onSuccess?: () => void }) {
  const { address } = useAccount()
  const [apiSubs, setApiSubs] = useState<string | null>(null)
  const [apiUsdt, setApiUsdt] = useState<string | null>(null)
  const [apiMerchant, setApiMerchant] = useState<string | null>(null)
  useEffect(() => {
    fetch(`${KEEPER_API_URL}/health`).then(r=>r.json()).then(j=>{
      if (j && j.SUBSCRIPTIONS_ADDRESS) setApiSubs(j.SUBSCRIPTIONS_ADDRESS)
      if (j && j.USDT_ADDRESS) setApiUsdt(j.USDT_ADDRESS)
      if (j && j.MERCHANT_ADDRESS) setApiMerchant(j.MERCHANT_ADDRESS)
    }).catch(()=>{})
  }, [])
  const resolvedUSDT = (apiUsdt || USDT_ADDRESS) as `0x${string}`
  const resolvedSUBS = (apiSubs || SUBSCRIPTIONS_ADDRESS) as `0x${string}`
  const { data: decimals } = useReadContract({ address: resolvedUSDT, abi: ERC20ABI, functionName: 'decimals' })
  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: resolvedUSDT,
    abi: ERC20ABI,
    functionName: 'allowance',
    args: address ? [address, resolvedSUBS] : undefined,
  })
  const [amount] = useState('5')
  const [interval, setInterval] = useState(5 * 60) // 5 minutes default
  const [startAt, setStartAt] = useState<number>(Math.floor(Date.now() / 1000) + 5 * 60)
  const [merchant, setMerchant] = useState<string>('')
  const publicClient = usePublicClient()

  useEffect(() => {
    // Default first charge to occur after the first interval (5m)
    setStartAt(Math.floor(Date.now() / 1000) + Number(interval || 0))
  }, [interval])
  useEffect(() => {
    if (apiMerchant) setMerchant(apiMerchant)
  }, [apiMerchant])


  useEffect(() => {
    console.log('Merchant set to', merchant)
    // fallback: if backend didn't provide merchant yet, use connected address
    if (!apiMerchant) setMerchant(address)
  }, [address, apiMerchant])

  const { writeContract, writeContractAsync, data: hash, isPending } = useWriteContract()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSub = !!address && !!decimals

  const onSubscribe = async () => {
    if (!decimals || !address || !publicClient) return
    setSubmitting(true)
    setError(null)
    try {
      const parsedAmount = parseUnits(amount || '0', decimals)
      const currentAllowance = (allowance as bigint | undefined) ?? 0n
      if (currentAllowance < parsedAmount) {
        const approveHash = await (writeContractAsync ? writeContractAsync({
          address: resolvedUSDT,
          abi: ERC20ABI,
          functionName: 'approve',
          args: [resolvedSUBS, parsedAmount * 20n], // approve 100 USDT if amount=5
        }) : writeContract({
          address: resolvedUSDT,
          abi: ERC20ABI,
          functionName: 'approve',
          args: [resolvedSUBS, parsedAmount * 20n],
        }) ) as `0x${string}` | undefined
        if (approveHash) {
          await publicClient.waitForTransactionReceipt({ hash: approveHash })
        }
        await refetchAllowance()
      }

      const safeInterval = Number.isFinite(interval) ? interval : 300
      const safeStartAt = Number.isFinite(startAt) ? startAt : Math.floor(Date.now() / 1000)

      const subHash = await (writeContractAsync ? writeContractAsync({
        address: resolvedSUBS,
        abi: SubscriptionsABI,
        functionName: 'subscribe',
        args: [resolvedUSDT, (merchant || address) as `0x${string}`, parsedAmount, BigInt(safeInterval), BigInt(safeStartAt)],
      }) : writeContract({
        address: resolvedSUBS,
        abi: SubscriptionsABI,
        functionName: 'subscribe',
        args: [resolvedUSDT, (merchant || address) as `0x${string}`, parsedAmount, BigInt(safeInterval), BigInt(safeStartAt)],
      })) as `0x${string}` | undefined
      if (subHash) {
        await publicClient.waitForTransactionReceipt({ hash: subHash })
      }
      // Register with keeper so it knows to process you
      try {
        const r = await fetch(`${KEEPER_API_URL}/register/${address}`, { method: 'POST' })
        if (!r.ok) console.warn('register failed')
      } catch {}
      if (onSuccess) onSuccess()
    } catch (e) {
      console.error(e)
      setError((e as Error).message || 'Subscription failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="font-medium">Create Subscription</div>
      <div className="grid grid-cols-2 gap-3 items-center">
        <label className="text-gray-200">Amount (USDT)</label>
        <input className="border border-slate-700 bg-slate-800 text-white p-2 rounded" value={amount} disabled />
        <label className="text-gray-200">Interval (seconds)</label>
        <input className="border border-slate-700 bg-slate-900 text-white p-2 rounded" type="number" value={interval} onChange={(e) => setInterval(parseInt(e.target.value||'0'))} />
        <label className="text-gray-200">Start At (unix)</label>
        <input className="border border-slate-700 bg-slate-900 text-white p-2 rounded" type="number" value={startAt} onChange={(e) => setStartAt(parseInt(e.target.value||'0'))} />
        <label className="text-gray-200">Merchant</label>
        <input className="border border-slate-700 bg-slate-800 text-white p-2 rounded" value={merchant} disabled placeholder="0x..." />
        <label className="text-gray-200">Contract</label>
        <div className="text-sm text-gray-300 break-all">{resolvedSUBS}</div>
        <label className="text-gray-200">USDT</label>
        <div className="text-sm text-gray-300 break-all">{resolvedUSDT}</div>
      </div>
      <button disabled={!canSub || isPending || submitting} onClick={onSubscribe} className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded disabled:opacity-50">
        {submitting ? 'Submitting...' : isPending ? 'Subscribing...' : 'Subscribe'}
      </button>
      {hash && <a target="_blank" className="text-blue-300 underline" href={`https://testnet.bscscan.com/tx/${hash}`}>Tx: {hash.slice(0,10)}...</a>}
      {error && <div className="text-sm text-rose-300">{error}</div>}
    </div>
  )
}
