import fs from 'fs'
import path from 'path'

async function main() {
  const env = (process.env.APP_ENV as string) || 'testnet'
  const chainKey = (process.env.APP_CHAIN as string) || 'bsc'
  const address = (process.env.ADDRESS as string) || ''
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
    throw new Error('Provide ADDRESS env var with a checksummed or hex address')
  }
  const cfgPath = path.join(__dirname, '..', '..', 'config', 'networks.json')
  const raw = fs.readFileSync(cfgPath, 'utf8')
  const json = JSON.parse(raw)
  if (!json.environments?.[env]?.chains?.[chainKey]) throw new Error(`No env/chain ${env}/${chainKey} in networks.json`)
  json.environments[env].chains[chainKey].subscriptions = json.environments[env].chains[chainKey].subscriptions || {}
  json.environments[env].chains[chainKey].subscriptions.address = address
  fs.writeFileSync(cfgPath, JSON.stringify(json, null, 2) + '\n')
  console.log('Updated subscriptions.address to', address, 'for', env, '/', chainKey)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})

