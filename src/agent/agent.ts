/**
 * The bookkeeping agent.
 *
 * Job: "Give me a statement of my wallet's stablecoin transfers for this month."
 * 1. Lists the wallet's token transfers for the month from Blockscout (free).
 * 2. Buys one receipt per transaction from the receipt service over x402,
 *    paying from the Altana session key. The session's daily cap is checked
 *    before every signature; when the cap is reached the agent stops and says so.
 * 3. Writes statement.csv and a run log with every settlement transaction.
 */
import fs from 'node:fs'
import path from 'node:path'
import { getAddress, type Address, type Hex } from 'viem'
import { x402Client, wrapFetchWithPayment } from '@x402/fetch'
import { ExactEvmScheme } from '@x402/evm/exact/client'
import { privateKeyToAccount } from 'viem/accounts'
import { isAltanaError } from '@altananetwork/sdk'
import { readKey, type Net } from '../config.js'
import { altanaClient, loadSession } from '../wallet.js'
import type { Receipt } from '../service/receipt.js'
import { linesFor, toCsv, totals } from './statement.js'

export type PayMode = 'altana' | 'eoa'

export type RunOptions = {
  net: Net
  owner: Address
  month: string // YYYY-MM
  serviceUrl: string
  max: number
  outDir: string
  mode: PayMode
  hashes?: Hex[]
}

export type Payment = { hash: Hex; status: number; settlement?: Hex; error?: string }

type BlockscoutTransfer = { transaction_hash: Hex; timestamp: string; token_type?: string }

/** The month's distinct transaction hashes that moved an ERC-20 token in or out of `owner`. */
export async function transferHashes(net: Net, owner: Address, month: string, max: number): Promise<Hex[]> {
  const [y, m] = month.split('-').map(Number)
  if (!y || !m) throw new Error('month must look like 2026-12')
  const start = Date.UTC(y, m - 1, 1)
  const end = Date.UTC(y, m, 1)
  const seen = new Set<Hex>()
  let params = ''
  for (let page = 0; page < 20 && seen.size < max; page++) {
    const url = `${net.blockscout}/api/v2/addresses/${owner}/token-transfers?type=ERC-20${params}`
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Blockscout ${res.status} for ${url}`)
    const body = (await res.json()) as { items: BlockscoutTransfer[]; next_page_params: Record<string, string> | null }
    let older = false
    for (const it of body.items) {
      const t = Date.parse(it.timestamp)
      if (t >= end) continue
      if (t < start) {
        older = true
        break
      }
      seen.add(it.transaction_hash)
      if (seen.size >= max) break
    }
    if (older || !body.next_page_params) break
    params = '&' + new URLSearchParams(body.next_page_params).toString()
  }
  return [...seen]
}

function settlementOf(res: Response): Hex | undefined {
  const h = res.headers.get('payment-response') ?? res.headers.get('x-payment-response')
  if (!h) return undefined
  try {
    return JSON.parse(Buffer.from(h, 'base64').toString('utf8'))?.transaction
  } catch {
    return undefined
  }
}

/** Returns a fetch that pays x402 challenges, from the Altana session (default) or a plain key. */
function payingFetch(net: Net, mode: PayMode): (url: string) => Promise<Response> {
  if (mode === 'eoa') {
    // Plain-key fallback: the agent wallet's own key signs EIP-3009 payments.
    // Only valid while that address has no EIP-7702 code (before any Altana action).
    const client = new x402Client()
    client.register('eip155:*', new ExactEvmScheme(privateKeyToAccount(readKey(net, 'admin'))))
    const f = wrapFetchWithPayment(fetch, client)
    return (url) => f(url)
  }
  const altana = altanaClient(net)
  const session = loadSession(net)
  return (url) => altana.fetchWithX402({ session, url, preferRail: 'eip3009' } as never)
}

export async function run(o: RunOptions) {
  fs.mkdirSync(o.outDir, { recursive: true })
  const hashes = o.hashes ?? (await transferHashes(o.net, o.owner, o.month, o.max))
  const pay = payingFetch(o.net, o.mode)
  const receipts: Receipt[] = []
  const payments: Payment[] = []
  let stopped: string | undefined
  for (const hash of hashes) {
    const url = `${o.serviceUrl.replace(/\/$/, '')}/receipt/${hash}`
    try {
      const res = await pay(url)
      const settlement = settlementOf(res)
      if (res.ok) receipts.push((await res.json()) as Receipt)
      payments.push({ hash, status: res.status, ...(settlement ? { settlement } : {}) })
    } catch (e) {
      const code = isAltanaError(e) ? (e as { code?: string }).code : undefined
      payments.push({ hash, status: 0, error: code ?? (e as Error).message.split('\n')[0] })
      if (code === 'spend_limit_exceeded') {
        stopped = 'daily spend cap reached; nothing more was signed'
        break
      }
    }
  }
  const lines = linesFor(o.owner, receipts)
  fs.writeFileSync(path.join(o.outDir, 'statement.csv'), toCsv(lines))
  const log = {
    network: o.net.label,
    owner: getAddress(o.owner),
    month: o.month,
    mode: o.mode,
    service: o.serviceUrl,
    asked: hashes.length,
    paid: payments.filter((p) => p.settlement).length,
    stopped: stopped ?? null,
    totals: totals(lines),
    payments,
  }
  fs.writeFileSync(path.join(o.outDir, 'run.json'), JSON.stringify(log, null, 2))
  return log
}
