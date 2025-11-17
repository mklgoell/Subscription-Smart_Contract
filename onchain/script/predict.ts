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

async function main() {
  const salt = getSaltHex()
  const provider = ethers.provider
  const network = await provider.getNetwork()

  // Detect EIP-2470 presence
  const code = await provider.getCode(EIP2470)
  const hasSingletonFactory = code && code !== '0x'

  // Subscriptions creation (no constructor args)
  const Subscriptions = await ethers.getContractFactory('Subscriptions')
  const initCode = Subscriptions.bytecode

  const preferredFactory = EIP2470
  const predicted = predictAddress(preferredFactory, salt, initCode)

  console.log('Network:', network.name, `(${network.chainId})`)
  console.log('Salt:', salt)
  console.log('Init code hash:', ethers.keccak256(initCode))
  console.log('Factory (preferred EIP-2470):', preferredFactory, hasSingletonFactory ? '(present)' : '(not deployed)')
  console.log('Predicted (using EIP-2470):', predicted)

  if (!hasSingletonFactory) {
    console.warn('WARN: EIP-2470 is not deployed on this chain. If you deploy via a fallback factory (at a chain-specific address), the final contract address WILL differ across chains unless you also standardize the fallback factory address via CREATE2.')
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})

