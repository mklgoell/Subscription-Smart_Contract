"use client"
import { createConfig, http } from 'wagmi'
import { bscTestnet } from 'wagmi/chains'
import { injected } from 'wagmi/connectors'
import { WC_PROJECT_ID, RPC_URL } from './config'

// Minimal wagmi config with Injected connector. Reown AppKit is initialized in page component.
export const wagmiConfig = createConfig({
  chains: [bscTestnet],
  transports: {
    [bscTestnet.id]: http(RPC_URL),
  },
  connectors: [injected()],
})

