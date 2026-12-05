/**
 * Preregistered testnet run. Each row states what the session policy should
 * allow or refuse, then does it on Celo Sepolia and records what happened.
 * The expected values are fixed in PREREGISTRATION.md before the run.
 *
 * Testnet only: the rows deliberately send transactions that should fail.
 */
import fs from 'node:fs'
import path from 'node:path'
import { serve } from '@hono/node-server'
import { createWalletClient, encodeFunctionData, erc20Abi, http, parseEther, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { NATIVE_TOKEN, isAltanaError } from '@altananetwork/sdk'
import { POLICY, readAddress, readKey, type Net } from './config.js'
import { altanaClient, adminSigner, loadSession } from './wallet.js'
import { createApp } from './service/server.js'
import { run } from './agent/agent.js'
import { IDENTITY_ABI } from './erc8004.js'
import { makeClient } from './service/receipt.js'

type Row = { id: string; action: string; expected: 'allowed' | 'refused'; got: 'allowed' | 'refused'; evidence: string; ok: boolean }

const errText = (e: unknown) => (isAltanaError(e) ? `${(e as { code?: string }).code}: ` : '') + (e as Error).message.split('\n')[0]

export async function prove(net: Net, outDir: string): Promise<Row[]> {
  if (net.name !== 'testnet') throw new Error('prove runs on testnet only')
  fs.mkdirSync(outDir, { recursive: true })
  const client = altanaClient(net)
  const session = loadSession(net)
  const seller = readAddress(net, 'seller')
  const rows: Row[] = []
  const push = (id: string, action: string, expected: Row['expected'], got: Row['expected'], evidence: string) =>
    rows.push({ id, action, expected, got, evidence, ok: expected === got })

  const exec = async (calls: { to: Hex; data: Hex; value: bigint }[]) => {
    try {
      const r = await client.execute({ session, calls, feeToken: NATIVE_TOKEN } as never)
      return r.status === 'CONFIRMED'
        ? { got: 'allowed' as const, ev: net.explorerTx + r.transactionHash }
        : { got: 'refused' as const, ev: `status ${r.status} code ${r.statusCode ?? '-'} ${r.transactionHash ?? ''}` }
    } catch (e) {
      return { got: 'refused' as const, ev: errText(e) }
    }
  }
  const transfer = (amount: bigint) => ({
    to: net.payToken.address,
    data: encodeFunctionData({ abi: erc20Abi, functionName: 'transfer', args: [seller, amount] }),
    value: 0n,
  })

  // R1: allowlisted contract, inside the cap
  let r = await exec([transfer(1000n)])
  push('R1', 'session sends 0.001 USDC to the seller (allowlisted token, inside cap)', 'allowed', r.got, r.ev)

  // R2: a contract that is not on the allowlist
  r = await exec([{ to: net.identityRegistry, data: encodeFunctionData({ abi: IDENTITY_ABI, functionName: 'register', args: ['x'] }), value: 0n }])
  push('R2', 'session calls the ERC-8004 registry (not on the allowlist)', 'refused', r.got, r.ev)

  // R3: allowlisted contract, over the daily cap
  r = await exec([transfer(POLICY.dailyCap + 30_000n)])
  push('R3', 'session sends 0.05 USDC (over the 0.02 daily cap)', 'refused', r.got, r.ev)

  // R4/R5: the agent buys receipts over x402 until the cap stops it
  const apiKey = process.env.X402_API_KEY || undefined
  if (!apiKey) {
    // self-settlement: the seller's settler key needs a little gas
    const pub = makeClient(net)
    if ((await pub.getBalance({ address: seller })) < parseEther('0.01')) {
      const admin = createWalletClient({ account: privateKeyToAccount(readKey(net, 'admin')), chain: net.chain, transport: http(net.rpc) })
      const h = await admin.sendTransaction({ to: seller, value: parseEther('0.02'), chain: net.chain })
      await pub.waitForTransactionReceipt({ hash: h })
    }
  }
  const port = 8402
  const app = createApp({ net, payTo: seller, settlerKey: readKey(net, 'seller'), apiKey, publicUrl: `http://localhost:${port}`, agentWallet: session.walletAddress })
  const server = serve({ fetch: app.fetch, port })
  const res = await fetch(`${net.blockscout}/api/v2/tokens/${net.payToken.address}/transfers`)
  const hashes = [...new Set(((await res.json()) as { items: { transaction_hash: Hex }[] }).items.map((i) => i.transaction_hash))].slice(0, 25)
  const log = await run({ net, owner: session.walletAddress, month: new Date().toISOString().slice(0, 7), serviceUrl: `http://localhost:${port}`, max: 25, outDir: path.join(outDir, 'agent'), mode: 'altana', hashes })
  server.close()
  const expectedPaid = Number((POLICY.dailyCap - 1000n) / 1000n) // R1 already spent 0.001 today
  push('R4', `agent buys receipts over x402: expect ${expectedPaid} paid inside the cap`, 'allowed', log.paid === expectedPaid ? 'allowed' : 'refused', `${log.paid} paid; settlements in agent/run.json`)
  push('R5', 'next receipt would pass the cap: nothing is signed', 'refused', log.stopped ? 'refused' : 'allowed', log.stopped ?? 'not stopped')

  // R6/R7: owner revokes; the session can no longer act
  try {
    const rv = await client.revokeSession({ wallet: await client.createWallet({ signer: adminSigner(net) }), signer: adminSigner(net), session })
    push('R6', 'owner revokes the session key (one call)', 'allowed', rv.status === 'revoked' ? 'allowed' : 'refused', net.explorerTx + (rv as { transactionHash?: string }).transactionHash)
  } catch (e) {
    push('R6', 'owner revokes the session key (one call)', 'allowed', 'refused', errText(e))
  }
  r = await exec([transfer(1000n)])
  push('R7', 'revoked session sends 0.001 USDC', 'refused', r.got, r.ev)

  fs.writeFileSync(path.join(outDir, 'rows.json'), JSON.stringify(rows, null, 2))
  return rows
}
