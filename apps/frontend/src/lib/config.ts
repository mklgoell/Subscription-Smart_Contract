export const CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID || 97)
export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || 'https://data-seed-prebsc-1-s1.binance.org:8545'
export const SUBSCRIPTIONS_ADDRESS = (process.env.NEXT_PUBLIC_SUBSCRIPTIONS_ADDRESS || '0x0000000000000000000000000000000000000000') as `0x${string}`
export const USDT_ADDRESS = (process.env.NEXT_PUBLIC_USDT_ADDRESS || '0x0000000000000000000000000000000000000000') as `0x${string}`
export const KEEPER_API_URL = process.env.NEXT_PUBLIC_KEEPER_API_URL || 'http://localhost:3001'
export const WC_PROJECT_ID = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || ''
// export const MERCHANT_ADDRESS='0xEf72350404eA7ab096b46Fcd25792c2af9671B7f'

