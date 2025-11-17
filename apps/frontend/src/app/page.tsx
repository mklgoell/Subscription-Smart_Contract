"use client"
import Connect from '../components/Connect'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createAppKit } from '@reown/appkit'
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi'
import { bscTestnet } from 'viem/chains'
import { WC_PROJECT_ID } from '../lib/config'

export default function Page() {
  useEffect(() => {
    // Initialize Reown AppKit once on mount
    try {
      const wagmiAdapter = new WagmiAdapter({ projectId: WC_PROJECT_ID, chains: [bscTestnet] })
      createAppKit({ adapters: [wagmiAdapter], projectId: WC_PROJECT_ID })
    } catch {}
  }, [])

  return (
        <main className="min-h-screen bg-hero text-white">
          <div className="container mx-auto px-6 py-16">
            <header className="flex items-center justify-between">
              <h1 className="text-3xl font-semibold">USDT Subscriptions</h1>
              <Connect />
            </header>
            <section className="mt-12 grid md:grid-cols-2 gap-8 items-center">
              <div>
                <h2 className="text-4xl font-bold leading-tight">Autopay subscriptions on BSC Testnet</h2>
                <p className="mt-4 text-white/80 max-w-xl">Create a subscription for 5 USDT and let our keeper process it automatically. Test mode validates allowance without moving funds.</p>
                <div className="mt-6 flex gap-3">
                  <Link href="/subscribe" className="btn btn-ghost">Create subscription</Link>
                  <Link href="/dashboard" className="btn btn-ghost">View dashboard</Link>
                </div>
              </div>
              <div className="card p-6 text-white-900">
                <div className="font-medium mb-2">How it works</div>
                <ol className="list-decimal pl-5 space-y-1 text-sm text-white-700">
                  <li>Sign up and connect your wallet</li>
                  <li>Approve USDT allowance</li>
                  <li>Create a 5 USDT / 5 min subscription</li>
                  <li>Keeper processes when due; dashboard shows charges</li>
                </ol>
              </div>
            </section>
          </div>
        </main>
  )
}
