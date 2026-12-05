/**
 * The ERC-8004 registration file for the capgate agent, built from settings so
 * the testnet and mainnet copies cannot drift apart.
 */
import type { Address } from 'viem'
import type { Net } from '../config.js'

export type RegistrationInput = {
  net: Net
  serviceUrl: string
  agentWallet: Address
  payTo: Address
  agentId?: bigint
}

export function registrationFile(i: RegistrationInput) {
  const file: Record<string, unknown> = {
    type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
    name: 'capgate',
    description:
      'Bookkeeping agent on Celo. It builds a monthly statement of a wallet\'s stablecoin transfers and pays a ' +
      'per-request receipt service over x402 from an Altana smart agentic wallet, inside a session key with a ' +
      'daily spend cap, a contract allowlist and an expiry.',
    image: 'https://prafullj0shi.github.io/capgate/assets/mark.png',
    services: [
      { name: 'web', endpoint: 'https://github.com/PrafullJ0shi/capgate' },
      ...(i.serviceUrl ? [{ name: 'receipts-x402', endpoint: `${i.serviceUrl.replace(/\/$/, '')}/receipt/{txHash}` }] : []),
      { name: 'wallet', endpoint: `${i.net.caip2}:${i.agentWallet}` },
      { name: 'payTo', endpoint: `${i.net.caip2}:${i.payTo}` },
    ],
    x402Support: Boolean(i.serviceUrl),
    active: true,
    supportedTrust: ['reputation'],
  }
  if (i.agentId !== undefined) {
    file.registrations = [{ agentId: Number(i.agentId), agentRegistry: `${i.net.caip2}:${i.net.identityRegistry}` }]
  }
  return file
}
