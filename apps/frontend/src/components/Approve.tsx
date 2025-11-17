"use client"
import { useAccount, useReadContract, useWriteContract } from 'wagmi'
import { formatUnits, parseUnits } from 'viem'
import { ERC20ABI } from '../lib/abi'
import { SUBSCRIPTIONS_ADDRESS, USDT_ADDRESS, KEEPER_API_URL } from '../lib/config'
import { useEffect, useState } from 'react'

export default function Approve() {
  const { address } = useAccount()
  const [apiSubs, setApiSubs] = useState<string | null>(null)
  const [apiUsdt, setApiUsdt] = useState<string | null>(null)
  useEffect(() => {
    fetch(`${KEEPER_API_URL}/health`).then(r=>r.json()).then(j=>{
      if (j && j.SUBSCRIPTIONS_ADDRESS) setApiSubs(j.SUBSCRIPTIONS_ADDRESS)
      if (j && j.USDT_ADDRESS) setApiUsdt(j.USDT_ADDRESS)
    }).catch(()=>{})
  }, [])
  const resolvedUSDT = (apiUsdt || USDT_ADDRESS) as `0x${string}`
  const resolvedSUBS = (apiSubs || SUBSCRIPTIONS_ADDRESS) as `0x${string}`

  const { data: decimals } = useReadContract({
    address: resolvedUSDT,
    abi: ERC20ABI,
    functionName: 'decimals',
  })
  const { data: balance } = useReadContract({
    address: resolvedUSDT,
    abi: ERC20ABI,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
  })
  const { data: allowance, refetch } = useReadContract({
    address: resolvedUSDT,
    abi: ERC20ABI,
    functionName: 'allowance',
    args: address ? [address, resolvedSUBS] : undefined,
  })
  const { writeContract, data: hash, isPending } = useWriteContract()

  // Fixed target allowance example; user cannot change for MVP
  const [target] = useState('100')

  const canApprove = !!address && !!decimals
  const doApprove = () => {
    if (!decimals) return
    const amount = parseUnits(target || '0', decimals)
    writeContract({
      address: resolvedUSDT,
      abi: ERC20ABI,
      functionName: 'approve',
      args: [resolvedSUBS, amount],
    }).then(() => setTimeout(() => refetch(), 3000)).catch(() => {})
  }

  return (
    <div className="space-y-2">
      <div className="font-medium">USDT Allowance</div>
      <div className="text-sm text-gray-300">Contract: {resolvedSUBS}</div>
      <div className="text-sm text-gray-300">USDT: {resolvedUSDT}</div>
      <div>
        Balance: {balance !== undefined && decimals !== undefined ? formatUnits(balance as bigint, decimals) : '-'} USDT
      </div>
      <div>
        Allowance: {allowance !== undefined && decimals !== undefined ? formatUnits(allowance as bigint, decimals) : '-'} USDT
      </div>
      <div className="flex gap-2 items-center">
        <input className="border border-slate-700 bg-slate-800 text-white p-2 rounded w-40" value={target} disabled />
        <button disabled={!canApprove || isPending} onClick={doApprove} className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded disabled:opacity-50">
          {isPending ? 'Approving...' : 'Approve'}
        </button>
      </div>
      {hash && <a target="_blank" className="text-blue-300 underline" href={`https://testnet.bscscan.com/tx/${hash}`}>Tx: {hash.slice(0,10)}...</a>}
    </div>
  )
}
