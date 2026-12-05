/**
 * x402 receipt service. One paid route:
 *
 *   GET /receipt/:hash   0.001 of the pay token per call, settled by Celo's facilitator
 *
 * Free routes: GET / (price list), GET /health, GET /agent.json (ERC-8004 file).
 */
import { Hono, type MiddlewareHandler } from 'hono'
import { paymentMiddleware, x402ResourceServer } from '@x402/hono'
import { ExactEvmScheme } from '@x402/evm/exact/server'
import { HTTPFacilitatorClient } from '@x402/core/server'
import { decodePaymentRequiredHeader } from '@x402/core/http'
import { formatUnits, type Address, type Hex } from 'viem'
import { RECEIPT_PRICE, type Net } from '../config.js'
import { buildReceipt } from './receipt.js'
import { registrationFile } from './agentcard.js'

export const HASH_RE = /^0x[0-9a-fA-F]{64}$/

/** Puts the 402 challenge in the JSON body as well as the header, so agents that read bodies see it. */
const mirrorChallenge: MiddlewareHandler = async (c, next) => {
  await next()
  const header = c.res.headers.get('PAYMENT-REQUIRED')
  if (c.res.status !== 402 || !header) return
  if (!c.res.headers.get('Content-Type')?.startsWith('application/json')) return
  c.res = new Response(JSON.stringify(decodePaymentRequiredHeader(header)), { status: 402, headers: c.res.headers })
}

/** Refuses a malformed hash before any payment is asked for, so nobody pays for a 400. */
const checkHash: MiddlewareHandler = async (c, next) => {
  const m = c.req.path.match(/^\/receipt\/(.*)$/)
  if (m && !HASH_RE.test(m[1] ?? '')) return c.json({ error: 'expected a 0x-prefixed 32-byte transaction hash' }, 400)
  await next()
}

export type ServiceOptions = {
  net: Net
  payTo: Address
  apiKey: string
  publicUrl: string
  agentWallet: Address
  agentId?: bigint
}

export function priceList(net: Net) {
  return {
    service: 'capgate receipts',
    network: net.label,
    route: 'GET /receipt/{txHash}',
    price: `${formatUnits(RECEIPT_PRICE, net.payToken.decimals)} ${net.payToken.symbol}`,
    asset: net.payToken.address,
    scheme: 'x402 exact (EIP-3009), settled by ' + net.facilitator,
  }
}

export function createApp(o: ServiceOptions): Hono {
  const facilitator = new HTTPFacilitatorClient({
    url: o.net.facilitator,
    createAuthHeaders: async () => {
      const h = { 'X-API-Key': o.apiKey }
      return { verify: h, settle: h, supported: h }
    },
  })
  const server = new x402ResourceServer(facilitator)
  server.register('eip155:*', new ExactEvmScheme())
  const routes = {
    'GET /receipt/:hash': {
      accepts: [
        {
          scheme: 'exact',
          network: o.net.caip2,
          payTo: o.payTo,
          price: {
            amount: RECEIPT_PRICE.toString(),
            asset: o.net.payToken.address,
            extra: { name: o.net.payToken.name, version: o.net.payToken.version },
          },
        },
      ],
      description: 'Receipt for one Celo transaction: time, parties, stablecoin transfers, fee, attribution tags',
      mimeType: 'application/json',
    },
  }
  const app = new Hono()
  app.get('/', (c) => c.json(priceList(o.net)))
  app.get('/health', (c) => c.json({ ok: true }))
  app.get('/agent.json', (c) =>
    c.json(registrationFile({ net: o.net, serviceUrl: o.publicUrl, agentWallet: o.agentWallet, payTo: o.payTo, agentId: o.agentId })),
  )
  app.use(checkHash)
  app.use(mirrorChallenge)
  app.use(paymentMiddleware(routes as never, server))
  app.get('/receipt/:hash', async (c) => {
    try {
      return c.json(await buildReceipt(o.net, c.req.param('hash') as Hex))
    } catch (e) {
      // A 4xx/5xx answer is not settled, so the buyer is not charged for a hash that is not on chain.
      return c.json({ error: 'transaction not found on ' + o.net.label, detail: (e as Error).message.split('\n')[0] }, 404)
    }
  })
  return app
}
