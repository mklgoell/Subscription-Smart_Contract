"use client"
import { useAccount, useConnect, useDisconnect } from 'wagmi'
import { useEffect, useMemo, useState } from 'react'

export default function Connect() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const { address, isConnecting, chain } = useAccount()
  const { connect, connectors, isPending: isConnectingWagmi } = useConnect()
  const { disconnect } = useDisconnect()

  const label = useMemo(() => {
    if (!address) return 'Connect Wallet'
    return `${address.slice(0, 6)}…${address.slice(-4)}`
  }, [address])

  const onConnect = async () => {
    // Prefer AppKit modal if available
    const anyWindow = window as any
    if (anyWindow?.appKit?.open) {
      try { await anyWindow.appKit.open() } catch {}
      return
    }
    // Fallback: use injected connector
    const injected = connectors.find(c => c.id === 'injected') || connectors[0]
    if (injected) connect({ connector: injected })
  }

  // Always return a consistent wrapper to avoid hydration mismatches
  return (
    <div className="flex items-center gap-3">
      {!mounted ? (
        <div className="px-3 py-2 rounded text-sm border border-white/10 bg-white/5 text-white/70">Wallet</div>
      ) : !address ? (
        <button onClick={onConnect} className="btn btn-ghost">
          {isConnecting || isConnectingWagmi ? 'Connecting…' : 'Connect Wallet'}
        </button>
      ) : (
        <>
          <span className="px-3 py-2 rounded text-sm border border-white/20 bg-white/10 text-white">{label}{chain ? ` · ${chain.name}` : ''}</span>
          <button onClick={() => disconnect()} className="btn btn-ghost">Disconnect</button>
        </>
      )}
    </div>
  )
}
