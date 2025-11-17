import fs from 'fs'
import path from 'path'

export type AppEnv = 'mainnet' | 'testnet' | 'devnet'

export interface TokenCfg { address?: string; symbol?: string; decimals: number }
export interface OracleCfg { chainlink?: Record<string, string> }
export interface RouterCfg { [key: string]: { address: string } }

export interface EvmChainCfg {
  chainId: number
  name: string
  rpcUrls: string[]
  explorer: string
  subscriptions: { address: string }
  merchant?: { address: string }
  tokens: { USDC?: TokenCfg; USDT?: TokenCfg; WNative?: TokenCfg }
  routers?: RouterCfg
  oracles?: OracleCfg
}

export interface SolanaCfg {
  cluster: 'mainnet-beta' | 'testnet' | 'devnet'
  rpcUrls: string[]
  explorer: string
  programs?: { subscriptions?: string }
  mints: { [k: string]: { mint: string; decimals: number } }
}

export interface SuiCfg {
  network: 'mainnet' | 'testnet' | 'devnet'
  rpcUrls: string[]
  explorer: string
  packages?: { subscriptions?: string }
  coins: { [k: string]: { type: string; decimals: number } }
}

export interface AptosCfg {
  network: 'mainnet' | 'testnet' | 'devnet'
  rpcUrls: string[]
  explorer: string
  modules?: { subscriptions?: string }
  coins: { [k: string]: { type: string; decimals: number } }
}

type AnyChainCfg = EvmChainCfg | SolanaCfg | SuiCfg | AptosCfg

export interface NetworksFile {
  version: number
  create2: { saltHex: `0x${string}` }
  environments: {
    mainnet?: { chains: Record<string, AnyChainCfg> }
    testnet?: { chains: Record<string, AnyChainCfg> }
    devnet?: { chains: Record<string, AnyChainCfg> }
  }
}

const CACHE: Record<string, any> = {}

export function loadNetworks(env: AppEnv = (process.env.APP_ENV as AppEnv) || 'testnet') {
  const file = path.join(__dirname, 'networks.json')
  if (!CACHE[file]) {
    const raw = fs.readFileSync(file, 'utf8')
    CACHE[file] = JSON.parse(raw) as NetworksFile
  }
  const data = CACHE[file] as NetworksFile
  const envCfg = (data.environments as any)[env]
  if (!envCfg) throw new Error(`No environment '${env}' in networks.json`)
  return { env, create2: data.create2, chains: envCfg.chains as Record<string, AnyChainCfg> }
}

export function getEvmChain(chains: Record<string, AnyChainCfg>, key: string): EvmChainCfg {
  const c = chains[key] as EvmChainCfg
  if (!c || typeof (c as any).chainId !== 'number') throw new Error(`Chain '${key}' is not an EVM config`)
  return c
}
