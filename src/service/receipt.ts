/**
 * The paid service: a plain-language receipt for one Celo transaction.
 *
 * Input is a transaction hash. Output is what a bookkeeper needs: when it
 * happened, who paid whom, which stablecoin, how much, what the network fee
 * was, and which apps tagged it (ERC-8021). Everything is read from the chain.
 */
import {
  createPublicClient,
  getAddress,
  decodeEventLog,
  formatUnits,
  http,
  parseAbi,
  type Address,
  type Hex,
  type Log,
  type PublicClient,
} from 'viem'
import { parseAttribution } from '@altananetwork/sdk'
import type { Net } from '../config.js'

export const TRANSFER_ABI = parseAbi(['event Transfer(address indexed from, address indexed to, uint256 value)'])
const ERC20_META = parseAbi([
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
])

export type TokenMeta = { symbol: string; decimals: number }

export type Transfer = {
  token: Address
  symbol: string
  from: Address
  to: Address
  amount: string
  raw: string
}

export type Receipt = {
  network: string
  hash: Hex
  status: 'success' | 'reverted'
  block: number
  time: string
  from: Address
  to: Address | null
  nativeValue: string
  fee: { amount: string; currency: string }
  transfers: Transfer[]
  attribution: string[]
}

/** Pulls ERC-20 Transfer events out of a receipt's logs. Pure, so it is tested without a network. */
export function decodeTransfers(logs: readonly Log[], meta: (token: Address) => TokenMeta): Transfer[] {
  const out: Transfer[] = []
  for (const log of logs) {
    if (log.topics.length !== 3) continue // ERC-721 Transfer has 4 topics; skip it
    try {
      const ev = decodeEventLog({ abi: TRANSFER_ABI, data: log.data, topics: log.topics as [Hex, ...Hex[]] })
      const m = meta(log.address)
      out.push({
        token: getAddress(log.address),
        symbol: m.symbol,
        from: ev.args.from,
        to: ev.args.to,
        amount: formatUnits(ev.args.value, m.decimals),
        raw: ev.args.value.toString(),
      })
    } catch {
      // not a Transfer event
    }
  }
  return out
}

/** Reads the ERC-8021 codes from transaction input, if any. */
export function attributionOf(input: Hex): string[] {
  try {
    return parseAttribution(input)?.codes ?? []
  } catch {
    return []
  }
}

export function makeClient(net: Net): PublicClient {
  return createPublicClient({ chain: net.chain, transport: http(net.rpc) }) as PublicClient
}

export async function buildReceipt(net: Net, hash: Hex, client: PublicClient = makeClient(net)): Promise<Receipt> {
  const [tx, rc] = await Promise.all([client.getTransaction({ hash }), client.getTransactionReceipt({ hash })])
  const block = await client.getBlock({ blockNumber: rc.blockNumber })
  const tokens = [...new Set(rc.logs.filter((l) => l.topics.length === 3).map((l) => l.address))]
  const metas = new Map<string, TokenMeta>()
  await Promise.all(
    tokens.map(async (t) => {
      try {
        const [symbol, decimals] = await Promise.all([
          client.readContract({ address: t, abi: ERC20_META, functionName: 'symbol' }),
          client.readContract({ address: t, abi: ERC20_META, functionName: 'decimals' }),
        ])
        metas.set(t.toLowerCase(), { symbol, decimals: Number(decimals) })
      } catch {
        metas.set(t.toLowerCase(), { symbol: '?', decimals: 18 })
      }
    }),
  )
  const feeCurrency = (tx as unknown as { feeCurrency?: Address | null }).feeCurrency ?? null
  const feeWei = rc.gasUsed * rc.effectiveGasPrice
  return {
    network: net.label,
    hash,
    status: rc.status,
    block: Number(rc.blockNumber),
    time: new Date(Number(block.timestamp) * 1000).toISOString(),
    from: getAddress(tx.from),
    to: tx.to ? getAddress(tx.to) : null,
    nativeValue: formatUnits(tx.value, 18),
    fee: feeCurrency
      ? { amount: feeWei.toString(), currency: `fee currency ${feeCurrency} (base units)` }
      : { amount: formatUnits(feeWei, 18), currency: 'CELO' },
    transfers: decodeTransfers(rc.logs, (t) => metas.get(t.toLowerCase()) ?? { symbol: '?', decimals: 18 }),
    attribution: attributionOf(tx.input),
  }
}
