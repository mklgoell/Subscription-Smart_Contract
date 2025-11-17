import { HardhatUserConfig } from 'hardhat/config'
import '@nomicfoundation/hardhat-toolbox'
import * as dotenv from 'dotenv'
import * as path from 'path'
import * as fs from 'fs'

// Load env from onchain/.env, then fall back to repo root .env
dotenv.config({ path: path.join(__dirname, ".env") });
dotenv.config({ path: path.join(__dirname, "..", ".env") });

// Load network config from repo-root config/networks.json
function loadRootNetworks() {
  try {
    const p = path.join(__dirname, '..', 'config', 'networks.json')
    const raw = fs.readFileSync(p, 'utf8')
    return JSON.parse(raw)
  } catch {
    return null
  }
}

const APP_ENV = (process.env.APP_ENV as 'mainnet' | 'testnet' | 'devnet') || 'testnet'
const APP_CHAIN = process.env.APP_CHAIN || 'bsc'
const rootCfg = loadRootNetworks()
const getEvmCfg = (env: string, chain: string) => rootCfg?.environments?.[env]?.chains?.[chain]
const evmCfg = getEvmCfg(APP_ENV, APP_CHAIN)

const BSC_RPC_URL = process.env.BSC_RPC_URL || evmCfg?.rpcUrls?.[0] || 'https://data-seed-prebsc-1-s1.binance.org:8545'
const PRIVATE_KEY = process.env.PRIVATE_KEY || "0x" + "0".repeat(64);

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: { enabled: true, runs: 200 }
    }
  },
  networks: {
    hardhat: {},
    bsctest: {
      url: BSC_RPC_URL,
      accounts: PRIVATE_KEY && PRIVATE_KEY !== '0x' + '0'.repeat(64) ? [PRIVATE_KEY] : [],
    },
    polygon: {
      url: getEvmCfg('mainnet', 'polygon')?.rpcUrls?.[0] || 'https://polygon-rpc.com',
      chainId: getEvmCfg('mainnet', 'polygon')?.chainId || 137,
      accounts: PRIVATE_KEY && PRIVATE_KEY !== '0x' + '0'.repeat(64) ? [PRIVATE_KEY] : [],
    },
    polygonMumbai: {
      url: getEvmCfg('testnet', 'polygon')?.rpcUrls?.[0] || 'https://rpc-mumbai.maticvigil.com/',
      chainId: getEvmCfg('testnet', 'polygon')?.chainId || 80001,
      accounts: PRIVATE_KEY && PRIVATE_KEY !== '0x' + '0'.repeat(64) ? [PRIVATE_KEY] : [],
    },
    arbitrum: {
      url: getEvmCfg('mainnet', 'arbitrum')?.rpcUrls?.[0] || 'https://arb1.arbitrum.io/rpc',
      chainId: getEvmCfg('mainnet', 'arbitrum')?.chainId || 42161,
      accounts: PRIVATE_KEY && PRIVATE_KEY !== '0x' + '0'.repeat(64) ? [PRIVATE_KEY] : [],
    },
    arbitrumGoerli: {
      url: getEvmCfg('testnet', 'arbitrum')?.rpcUrls?.[0] || 'https://goerli-rollup.arbitrum.io/rpc',
      chainId: getEvmCfg('testnet', 'arbitrum')?.chainId || 421613,
      accounts: PRIVATE_KEY && PRIVATE_KEY !== '0x' + '0'.repeat(64) ? [PRIVATE_KEY] : [],
    },
    remote: {
      // Uses APP_ENV + APP_CHAIN from repo config to select RPC
      url: BSC_RPC_URL,
      chainId: evmCfg?.chainId,
      accounts: PRIVATE_KEY && PRIVATE_KEY !== '0x' + '0'.repeat(64) ? [PRIVATE_KEY] : [],
    },
  },
  paths: {
    sources: "contracts",
    tests: "test",
    cache: "cache",
    artifacts: "artifacts"
  }
};

export default config;
