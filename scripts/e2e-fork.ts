/**
 * Local end-to-end check on an anvil fork of Celo Sepolia. Nothing reaches a
 * live network: settlement transactions land on the fork only.
 *
 *   anvil --fork-url https://forno.celo-sepolia.celo-testnet.org --port 8547
 *   npx tsx scripts/e2e-fork.ts
 *
 * Uses throwaway buyer, seller and settler keys that exist only for this run.
 */
import { serve } from '@hono/node-server'
import { createPublicClient, createTestClient, createWalletClient, erc20Abi, http, parseEther, type Hex } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { x402Client, wrapFetchWithPayment } from '@x402/fetch'
import { ExactEvmScheme } from '@x402/evm/exact/client'
import { NETS } from '../src/config.js'
import { createApp } from '../src/service/server.js'

const FORK = process.env.FORK_RPC ?? 'http://127.0.0.1:8547'
const net = NETS.testnet
// A fresh throwaway buyer. (anvil's public test keys carry EIP-7702 code on Celo Sepolia, which breaks EOA signatures.)
const BUYER = generatePrivateKey()
const seller = privateKeyToAccount(generatePrivateKey())
const buyer = privateKeyToAccount(BUYER)

const test = createTestClient({ mode: 'anvil', chain: net.chain, transport: http(FORK) })
const pub = createPublicClient({ chain: net.chain, transport: http(FORK) })
// Fund the buyer on the fork by impersonating an address that already holds test USDC there.
const HOLDER = (process.env.FORK_USDC_HOLDER ?? '0x70997970C51812dc3A010C7d01b50e0d17dc79C8') as Hex
await test.impersonateAccount({ address: HOLDER })
await test.setBalance({ address: HOLDER, value: parseEther('1') })
const w = createWalletClient({ chain: net.chain, transport: http(FORK) })
const fundTx = await w.writeContract({ account: HOLDER, address: net.payToken.address, abi: erc20Abi, functionName: 'transfer', args: [buyer.address, 100_000n], chain: net.chain })
await pub.waitForTransactionReceipt({ hash: fundTx })
await test.stopImpersonatingAccount({ address: HOLDER })
const bal = (a: Hex) => pub.readContract({ address: net.payToken.address, abi: erc20Abi, functionName: 'balanceOf', args: [a] })

// A real Celo Sepolia transaction to buy a receipt for.
const res = await fetch(`${net.blockscout}/api/v2/tokens/${net.payToken.address}/transfers`)
const hash = ((await res.json()) as { items: { transaction_hash: Hex }[] }).items[0]!.transaction_hash

const settlerKey = generatePrivateKey()
await test.setBalance({ address: privateKeyToAccount(settlerKey).address, value: parseEther('1') }) // gas on the fork only
const app = createApp({ net, payTo: seller.address, settlerKey, publicUrl: 'http://localhost:8499', agentWallet: buyer.address, rpcUrl: FORK })
const server = serve({ fetch: app.fetch, port: 8499 })

const rows: { row: string; expected: string; got: string; ok: boolean }[] = []
const check = (row: string, expected: string, got: string) => rows.push({ row, expected, got, ok: expected === got })

const free = await fetch('http://localhost:8499/receipt/0x1234')
check('malformed hash', '400', String(free.status))
const missing = await fetch('http://localhost:8499/receipt/0x' + '0'.repeat(64))
check('hash not on chain, no charge', '404', String(missing.status))
const unpaid = await fetch(`http://localhost:8499/receipt/${hash}`)
check('no payment header', '402', String(unpaid.status))

const before = await bal(seller.address)
const client = new x402Client()
client.register('eip155:*', new ExactEvmScheme(buyer))
const pay = wrapFetchWithPayment(fetch, client)
const paid = await pay(`http://localhost:8499/receipt/${hash}`)
const body = (await paid.json()) as { hash?: string; payment?: { tx?: string }; error?: string }
if (paid.status !== 200) console.error("paid status", paid.status, JSON.stringify(body).slice(0, 600))
check('paid request', '200', String(paid.status))
check('receipt is for the asked hash', hash.toLowerCase(), String(body.hash).toLowerCase())
const after = await bal(seller.address)
check('seller received 0.001 USDC on the fork', '1000', (after - before).toString())

console.log(JSON.stringify({ hash, settlementOnFork: body.payment?.tx, rows }, null, 2))
server.close()
process.exit(rows.every((r) => r.ok) ? 0 : 1)
