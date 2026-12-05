/**
 * The Altana smart agentic wallet and the agent's session key.
 *
 * The owner's admin key turns its address into an Altana smart account
 * (EIP-7702, so the wallet address is the admin address). The owner grants the
 * agent a session key that may only call the pay token's contract, may spend at
 * most POLICY.dailyCap of it per UTC day, and expires after POLICY.expirySeconds.
 * The account checks all three on chain; revoking is one transaction.
 */
import fs from 'node:fs'
import {
  createClient,
  deserializeSession,
  serializeSession,
  signerFromPrivateKey,
  type Client,
  type Session,
  type SessionPermissions,
} from '@altananetwork/sdk'
import { parseEther, type Address } from 'viem'
import { POLICY, attributionCode, readKey, sessionFile, type Net } from './config.js'

export function altanaClient(net: Net, serviceUrl?: string): Client {
  const code = attributionCode()
  return createClient({
    chains: [net.altana],
    ...(code ? { appCode: code } : {}),
    agentIdentity: {
      name: 'capgate',
      description:
        'Bookkeeping agent: builds monthly stablecoin statements and pays a per-request receipt service over x402, ' +
        'inside a capped, allowlisted, expiring Altana session key.',
      ...(serviceUrl ? { endpoint: serviceUrl } : {}),
    },
  } as Parameters<typeof createClient>[0])
}

export function adminSigner(net: Net) {
  return signerFromPrivateKey(readKey(net, 'admin'))
}

export function sessionSigner(net: Net) {
  return signerFromPrivateKey(readKey(net, 'session'))
}

/** Native cap for relay fees on the session's own transactions (proof rows). Testnet only. */
export function nativeFeeCap(net: Net): bigint {
  return net.name === 'testnet' ? parseEther('0.05') : 0n
}

/** The policy the owner grants. Exported so tests and docs show the exact values. */
export function sessionPolicy(net: Net): { permissions: SessionPermissions; expirySeconds: number } {
  const spend: { limit: bigint; period: 'day'; token?: Address }[] = [
    { limit: POLICY.dailyCap, period: 'day', token: net.payToken.address },
  ]
  const native = nativeFeeCap(net)
  if (native > 0n) spend.push({ limit: native, period: 'day' })
  return {
    permissions: { calls: [{ to: net.payToken.address }], spend },
    expirySeconds: POLICY.expirySeconds,
  }
}

export function saveSession(net: Net, s: Session): void {
  fs.writeFileSync(sessionFile(net), JSON.stringify(serializeSession(s), null, 2), { mode: 0o600 })
}

export function loadSession(net: Net): Session {
  const f = sessionFile(net)
  if (!fs.existsSync(f)) throw new Error(`No session yet (${f}). Run: capgate grant`)
  return deserializeSession(JSON.parse(fs.readFileSync(f, 'utf8')), sessionSigner(net))
}
