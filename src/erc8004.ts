/**
 * ERC-8004 identity registration sent straight from the agent wallet's key.
 *
 * Used where the Altana SDK's own registration is not available (for example
 * before the wallet's first Altana action). Every transaction carries the
 * attribution tag when ATTRIBUTION_CODE is set; on mainnet resolveNet() refuses
 * to run without one.
 */
import { createWalletClient, concat, encodeFunctionData, http, parseAbi, parseEventLogs, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { toDataSuffix } from '@celo/attribution-tags'
import { attributionCode, readKey, type Net } from './config.js'
import { makeClient } from './service/receipt.js'

export const IDENTITY_ABI = parseAbi([
  'function register(string agentURI) returns (uint256 agentId)',
  'function setAgentURI(uint256 agentId, string newURI)',
  'function balanceOf(address owner) view returns (uint256)',
  'function tokenURI(uint256 tokenId) view returns (string)',
  'event Registered(uint256 indexed agentId, string agentURI, address indexed owner)',
])

/** Appends the ERC-8021 suffix for `code` to calldata. */
export function tagged(data: Hex, code: string | undefined): Hex {
  return code ? concat([data, toDataSuffix(code) as Hex]) : data
}

export async function registerIdentity(net: Net, agentUri: string): Promise<{ hash: Hex; agentId?: bigint }> {
  const account = privateKeyToAccount(readKey(net, 'admin'))
  const pub = makeClient(net)
  const wallet = createWalletClient({ account, chain: net.chain, transport: http(net.rpc) })
  const data = tagged(encodeFunctionData({ abi: IDENTITY_ABI, functionName: 'register', args: [agentUri] }), attributionCode())
  const hash = await wallet.sendTransaction({ to: net.identityRegistry, data, chain: net.chain })
  const rc = await pub.waitForTransactionReceipt({ hash })
  if (rc.status !== 'success') throw new Error(`register reverted: ${net.explorerTx}${hash}`)
  const ev = parseEventLogs({ abi: IDENTITY_ABI, logs: rc.logs, eventName: 'Registered' })[0]
  return { hash, agentId: ev?.args.agentId }
}

export async function identityCount(net: Net, owner: Hex): Promise<bigint> {
  return makeClient(net).readContract({ address: net.identityRegistry, abi: IDENTITY_ABI, functionName: 'balanceOf', args: [owner] })
}
