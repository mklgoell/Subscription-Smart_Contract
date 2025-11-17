import { ethers } from 'hardhat'
import fs from 'fs'
import path from 'path'

const EIP2470 = '0xce0042B868300000d44A59004Da54A005ffdcf9f'

function loadNetworks() {
  const p = path.join(__dirname, '..', '..', 'config', 'networks.json')
  const raw = fs.readFileSync(p, 'utf8')
  return JSON.parse(raw)
}

function getSaltHex(): string {
  const cfg = loadNetworks()
  const salt = cfg?.create2?.saltHex
  if (!salt || !salt.startsWith('0x') || salt.length !== 66) {
    throw new Error('Invalid create2.saltHex in config/networks.json (expect 32-byte hex)')
  }
  return salt
}

function predictAddress(factory: string, saltHex: string, initCode: string) {
  const initCodeHash = ethers.keccak256(initCode as any)
  const packed = ethers.solidityPacked(
    ['bytes1', 'address', 'bytes32', 'bytes32'],
    ['0xff', factory, saltHex, initCodeHash]
  )
  const hash = ethers.keccak256(packed)
  return `0x${hash.slice(-40)}`.toLowerCase()
}

async function deployViaEIP2470(initCode: string, salt: string) {
  const code = await ethers.provider.getCode(EIP2470)
  if (!code || code === '0x') throw new Error('EIP-2470 Singleton Factory not deployed on this chain')
  const abi = [
    'function deploy(bytes memory initCode, bytes32 salt) payable returns (address deployed)'
  ]
  const signer = (await ethers.getSigners())[0]
  const factory = new ethers.Contract(EIP2470, abi, signer)
  const tx = await factory.deploy(initCode, salt, { value: 0 })
  const receipt = await tx.wait()
  return receipt
}

async function deployViaFallback(initCode: string, salt: string) {
  const [deployer] = await ethers.getSigners()
  const Fallback = await ethers.getContractFactory('Create2Deployer', deployer)
  const fallback = await Fallback.deploy()
  await fallback.waitForDeployment()
  const addr = await fallback.getAddress()
  console.warn('WARN: Using fallback Create2Deployer at', addr, '\n      This address likely differs per chain. Contracts deployed via it will also differ across chains unless you also deploy the fallback at a common address via CREATE2.')
  const tx = await fallback.deploy(salt, initCode)
  const receipt = await tx.wait()
  return { receipt, fallback }
}

async function main() {
  const salt = getSaltHex()
  const net = await ethers.provider.getNetwork()
  console.log('Network:', net.name, `(${net.chainId})`)

  const Subscriptions = await ethers.getContractFactory('Subscriptions')
  const initCode = Subscriptions.bytecode

  // Prefer EIP-2470
  const predictedViaEip2470 = predictAddress(EIP2470, salt, initCode)
  console.log('Predicted (EIP-2470):', predictedViaEip2470)

  let receipt: any
  let usedFactory: string
  try {
    receipt = await deployViaEIP2470(initCode, salt)
    usedFactory = EIP2470
    console.log('Deployed via EIP-2470, tx:', receipt?.hash || receipt?.transactionHash)
  } catch (e: any) {
    console.warn('EIP-2470 not available or failed:', e?.message || e)
    const { receipt: r, fallback } = await deployViaFallback(initCode, salt)
    receipt = r
    usedFactory = await fallback.getAddress()
    console.log('Deployed via fallback, tx:', receipt?.hash || receipt?.transactionHash)
  }

  // Read deployed address from logs or compute from factory
  const deployed = predictAddress(usedFactory, salt, initCode)
  console.log('Predicted (used factory):', deployed)

  // Verify code at predicted address
  const codeAt = await ethers.provider.getCode(deployed)
  if (!codeAt || codeAt === '0x') {
    console.error('ERROR: No code at predicted address. Deployment may have failed.')
    process.exit(1)
  }
  console.log('OK: Code found at predicted address', deployed)

  // Optionally write back to config/networks.json when APP_ENV + APP_CHAIN are set
  const env = (process.env.APP_ENV as string) || ''
  const chainKey = (process.env.APP_CHAIN as string) || ''
  if (env && chainKey) {
    try {
      const cfgPath = path.join(__dirname, '..', '..', 'config', 'networks.json')
      const raw = fs.readFileSync(cfgPath, 'utf8')
      const json = JSON.parse(raw)
      if (!json.environments?.[env]?.chains?.[chainKey]) throw new Error(`No env/chain ${env}/${chainKey} in networks.json`)
      json.environments[env].chains[chainKey].subscriptions = json.environments[env].chains[chainKey].subscriptions || {}
      json.environments[env].chains[chainKey].subscriptions.address = deployed
      fs.writeFileSync(cfgPath, JSON.stringify(json, null, 2) + '\n')
      console.log('Wrote subscriptions.address to config/networks.json ->', env, '/', chainKey)
    } catch (e: any) {
      console.warn('WARN: Failed to write config/networks.json:', e?.message || e)
    }
  } else {
    console.log('Tip: set APP_ENV and APP_CHAIN to auto-write address into config/networks.json.')
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
