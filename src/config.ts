/**
 * Network settings and the safety rules every command goes through.
 *
 * Testnet (Celo Sepolia) is the default. Mainnet needs two explicit settings:
 * CAPGATE_ALLOW_MAINNET=yes and an ATTRIBUTION_CODE, so no mainnet
 * transaction can ever leave without the hackathon's attribution tag.
 */
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { getAddress, type Address, type Hex } from 'viem'
import { celo, celoSepolia } from 'viem/chains'
import { CELO, CELO_SEPOLIA, type NetworkConfig } from '@altananetwork/sdk'

try {
  process.loadEnvFile()
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
}

export type NetName = 'testnet' | 'mainnet'

export type Token = { symbol: string; address: Address; decimals: number; name: string; version: string }

export type Net = {
  name: NetName
  label: string
  chain: typeof celo | typeof celoSepolia
  altana: NetworkConfig
  caip2: `eip155:${number}`
  rpc: string
  facilitator: string
  blockscout: string
  explorerTx: string
  explorerAddress: string
  /** The token the receipt service charges in. The testnet facilitator settles USDC only. */
  payToken: Token
  identityRegistry: Address
}

export const NETS: Record<NetName, Net> = {
  testnet: {
    name: 'testnet',
    label: 'Celo Sepolia (testnet)',
    chain: celoSepolia,
    altana: CELO_SEPOLIA,
    caip2: 'eip155:11142220',
    rpc: 'https://forno.celo-sepolia.celo-testnet.org',
    facilitator: 'https://api.x402.sepolia.celo.org',
    blockscout: 'https://celo-sepolia.blockscout.com',
    explorerTx: 'https://celo-sepolia.blockscout.com/tx/',
    explorerAddress: 'https://celo-sepolia.blockscout.com/address/',
    payToken: {
      symbol: 'USDC',
      address: getAddress('0x01C5C0122039549AD1493B8220cABEdD739BC44E'),
      decimals: 6,
      name: 'USDC',
      version: '2',
    },
    identityRegistry: getAddress('0x8004A818BFB912233c491871b3d84c89A494BD9e'),
  },
  mainnet: {
    name: 'mainnet',
    label: 'Celo mainnet',
    chain: celo,
    altana: CELO,
    caip2: 'eip155:42220',
    rpc: 'https://forno.celo.org',
    facilitator: 'https://api.x402.celo.org',
    blockscout: 'https://celo.blockscout.com',
    explorerTx: 'https://celoscan.io/tx/',
    explorerAddress: 'https://celoscan.io/address/',
    payToken: {
      symbol: 'USDT',
      address: getAddress('0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e'),
      decimals: 6,
      name: 'Tether USD',
      version: '1',
    },
    identityRegistry: getAddress('0x8004A169FB4a3325136EB29fA0ceB6D2e539a432'),
  },
}

const CODE_RE = /^[a-z0-9_]{1,32}$/

/** Checks an ERC-8021 attribution code: lowercase letters, digits, underscores, up to 32 characters. */
export function isValidCode(code: string): boolean {
  return CODE_RE.test(code)
}

/**
 * Picks the network and enforces the mainnet rules.
 * Throws instead of returning a mainnet config that could send an untagged transaction.
 */
export function resolveNet(env: NodeJS.ProcessEnv = process.env): Net {
  const name = (env.CAPGATE_NETWORK ?? 'testnet').toLowerCase()
  if (name !== 'testnet' && name !== 'mainnet') throw new Error(`CAPGATE_NETWORK must be testnet or mainnet, got "${name}"`)
  if (name === 'mainnet') {
    if (env.CAPGATE_ALLOW_MAINNET !== 'yes') {
      throw new Error('Mainnet is locked. Set CAPGATE_ALLOW_MAINNET=yes only after the attribution tag is in ATTRIBUTION_CODE.')
    }
    const code = env.ATTRIBUTION_CODE ?? ''
    if (!isValidCode(code)) {
      throw new Error('Mainnet needs ATTRIBUTION_CODE (your Loops House tag, lowercase letters, digits and underscores).')
    }
  }
  const code = env.ATTRIBUTION_CODE
  if (code !== undefined && code !== '' && !isValidCode(code)) {
    throw new Error(`ATTRIBUTION_CODE "${code}" is not a valid ERC-8021 code`)
  }
  // CAPGATE_RPC points at another node, e.g. a local anvil fork for a dry run.
  return env.CAPGATE_RPC ? { ...NETS[name], rpc: env.CAPGATE_RPC } : NETS[name]
}

/** The attribution code to append, or undefined on testnet when none is set. */
export function attributionCode(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const c = env.ATTRIBUTION_CODE
  return c ? c : undefined
}

/** Folder that holds keys and session files. Never inside the repository. */
export function secretsDir(env: NodeJS.ProcessEnv = process.env): string {
  const dir = env.CAPGATE_SECRETS_DIR ?? path.join(os.homedir(), '.capgate')
  const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
  if (path.resolve(dir).startsWith(repo + path.sep)) throw new Error('CAPGATE_SECRETS_DIR must be outside the repository')
  return dir
}

export type Role = 'admin' | 'session' | 'seller'

/** Reads a private key for a role from <secrets>/<net>-<role>.priv. The value is never logged. */
export function readKey(net: Net, role: Role, env: NodeJS.ProcessEnv = process.env): Hex {
  const file = path.join(secretsDir(env), `${net.name}-${role}.priv`)
  if (!fs.existsSync(file)) throw new Error(`Missing key file ${file}. Run: capgate keys`)
  const k = fs.readFileSync(file, 'utf8').trim()
  if (!/^0x[0-9a-fA-F]{64}$/.test(k)) throw new Error(`${file} is not a 32-byte hex private key`)
  return k as Hex
}

export function readAddress(net: Net, role: Role, env: NodeJS.ProcessEnv = process.env): Address {
  const file = path.join(secretsDir(env), `${net.name}-${role}.addr`)
  return getAddress(fs.readFileSync(file, 'utf8').trim())
}

export function sessionFile(net: Net, env: NodeJS.ProcessEnv = process.env): string {
  return path.join(secretsDir(env), `${net.name}-session.json`)
}

/** Price of one receipt, in the pay token's base units (6 decimals): 0.001. */
export const RECEIPT_PRICE = 1000n

/** Session policy: daily cap on the pay token, and how long the key lives. */
export const POLICY = {
  dailyCap: 20_000n, // 0.02 of the pay token per UTC day
  expirySeconds: 3 * 24 * 60 * 60,
}
