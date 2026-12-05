/**
 * x402 receipt service. One paid route:
 *
 *   GET /receipt/:hash   0.001 of the pay token per call
 *
 * Payments use the x402 "exact" scheme on the EIP-3009 rail. With
 * X402_API_KEY set, Celo's hosted facilitator (x402.celo.org) settles them and
 * pays the gas; without it the seller key settles them itself.
 *
 * The receipt is built before payment is asked for, so nobody is charged for a
 * hash that is not on chain. Free routes: GET /, GET /health, GET /agent.json.
 */
import { Hono } from 'hono'
import { formatUnits, type Address, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import {
  createX402Merchant,
  CELO_FACILITATOR_URL,
  CELO_SEPOLIA_FACILITATOR_URL,
  USDC_CELO_SEPOLIA,
  USDT_CELO,
} from '@altananetwork/x402-server'
import { RECEIPT_PRICE, type Net } from '../config.js'
import { buildReceipt, type Receipt } from './receipt.js'
import { registrationFile } from './agentcard.js'

export const HASH_RE = /^0x[0-9a-fA-F]{64}$/

/**
 * x402 v2 clients such as @x402/fetch read the challenge from the
 * PAYMENT-REQUIRED header; the merchant puts it in the body. Send both.
 */
async function withChallengeHeader(res: Response): Promise<Response> {
  if (res.status !== 402) return res
  const text = await res.text()
  const headers = new Headers(res.headers)
  try {
    headers.set('PAYMENT-REQUIRED', Buffer.from(text).toString('base64'))
  } catch {
    // leave the body-only challenge as it is
  }
  return new Response(text, { status: 402, headers })
}

export type ServiceOptions = {
  net: Net
  payTo: Address
  /** Key of the seller's settler account (gas only when self-settling, never holds the earnings). */
  settlerKey: Hex
  apiKey?: string
  publicUrl: string
  agentWallet: Address
  agentId?: bigint
  /** Override the RPC (tests point this at a local fork). */
  rpcUrl?: string
  /** Override how a receipt is built (tests). */
  build?: (hash: Hex) => Promise<Receipt>
}

export function priceList(net: Net, viaFacilitator: boolean) {
  return {
    service: 'capgate receipts',
    network: net.label,
    route: 'GET /receipt/{txHash}',
    price: `${formatUnits(RECEIPT_PRICE, net.payToken.decimals)} ${net.payToken.symbol}`,
    asset: net.payToken.address,
    scheme: 'x402 exact, EIP-3009',
    settledBy: viaFacilitator ? net.facilitator : 'seller key',
  }
}

export function createApp(o: ServiceOptions): Hono {
  const token = o.net.name === 'mainnet' ? USDT_CELO : USDC_CELO_SEPOLIA
  const rpcUrl = o.rpcUrl ?? o.net.rpc
  const base = o.publicUrl.replace(/\/$/, '')
  const merchant = createX402Merchant({
      chainId: o.net.chain.id,
      payTo: o.payTo,
      price: RECEIPT_PRICE,
      minPrice: RECEIPT_PRICE,
      maxPrice: RECEIPT_PRICE,
      rails: [{ rail: 'eip3009', token }],
      resource: { url: `${base}/receipt/{txHash}`, description: 'Receipt for one Celo transaction', mimeType: 'application/json' },
      description: 'Receipt for one Celo transaction: time, parties, stablecoin transfers, fee, attribution tags',
      facilitator: privateKeyToAccount(o.settlerKey),
      rpcUrl,
      chain: o.net.chain as never,
      ...(o.apiKey
        ? { facilitatorService: { url: o.net.name === 'mainnet' ? CELO_FACILITATOR_URL : CELO_SEPOLIA_FACILITATOR_URL, apiKey: o.apiKey } }
        : {}),
    })
  const build = o.build ?? ((h: Hex) => buildReceipt(o.net, h))

  const app = new Hono()
  app.get('/', (c) => c.json(priceList(o.net, Boolean(o.apiKey))))
  app.get('/health', (c) => c.json({ ok: true }))
  app.get('/agent.json', (c) =>
    c.json(registrationFile({ net: o.net, serviceUrl: base, agentWallet: o.agentWallet, payTo: o.payTo, agentId: o.agentId })),
  )
  app.get('/receipt/:hash', async (c) => {
    const hash = c.req.param('hash')
    if (!HASH_RE.test(hash)) return c.json({ error: 'expected a 0x-prefixed 32-byte transaction hash' }, 400)
    let receipt: Receipt
    try {
      receipt = await build(hash as Hex)
    } catch (e) {
      return c.json({ error: `transaction not found on ${o.net.label}; nothing was charged` }, 404)
    }
    const { response, receipt: paid } = await merchant.guard(c.req.raw)
    if (response) return withChallengeHeader(response)
    const headers: Record<string, string> = {}
    if (paid?.txHash) {
      headers['payment-response'] = Buffer.from(
        JSON.stringify({ success: true, transaction: paid.txHash, network: o.net.caip2, payer: paid.payer }),
      ).toString('base64')
    }
    return c.json({ ...receipt, payment: { tx: paid?.txHash, settledVia: paid?.settledVia, settlement: paid?.settlement } }, 200, headers)
  })
  return app
}
