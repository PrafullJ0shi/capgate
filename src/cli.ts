/**
 * capgate command line. Run `capgate help` for the list.
 * Network comes from CAPGATE_NETWORK (testnet by default). Keys come from
 * CAPGATE_SECRETS_DIR and are never printed.
 */
import fs from 'node:fs'
import path from 'node:path'
import { serve } from '@hono/node-server'
import { createPublicClient, createWalletClient, parseEther, erc20Abi, formatUnits, formatEther, getAddress, http, type Address, type Hex } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { verifyTx } from '@celo/attribution-tags'
import { POLICY, attributionCode, readAddress, readKey, resolveNet, secretsDir, type Net } from './config.js'
import { createApp, priceList } from './service/server.js'
import { registrationFile } from './service/agentcard.js'
import { attributionOf, buildReceipt } from './service/receipt.js'
import { altanaClient, adminSigner, loadSession, saveSession, sessionPolicy, sessionSigner } from './wallet.js'
import { run, transferHashes, type PayMode } from './agent/agent.js'
import { identityCount, registerIdentity, tagged } from './erc8004.js'
import { prove } from './prove.js'

const HELP = `capgate <command> [options]

  keys                      create missing keys in CAPGATE_SECRETS_DIR, print public addresses
  addresses                 print the wallet, session and payTo addresses
  balances                  native and pay-token balances of those addresses
  quote                     what granting the session would cost (reads only, sends nothing)
  grant                     owner grants the agent's session key and approves the pay token as signature checker
  revoke                    owner revokes the session key (one transaction)
  register-8004 <uri>       register the agent wallet on the ERC-8004 identity registry
  fund-settler <CELO>       agent wallet sends gas (at most 0.1 CELO) to the seller's settler key, tagged
  card [agentId]            print the ERC-8004 registration file
  serve                     start the x402 receipt service (X402_API_KEY: settle via x402.celo.org)
  receipt <hash>            build one receipt locally, free, no payment
  statement <owner> <YYYY-MM> [--max N] [--eoa] [--hashes h1,h2] run the bookkeeping agent
  prove [--out dir]         testnet only: run the preregistered allow/refuse rows
  verify-tag <hash>         read the ERC-8021 attribution codes of a transaction

Env: CAPGATE_NETWORK=testnet|mainnet, CAPGATE_SECRETS_DIR, ATTRIBUTION_CODE, CAPGATE_RPC,
     CAPGATE_ALLOW_MAINNET=yes (mainnet only), X402_API_KEY, SERVICE_URL, PORT`

function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}

const json = (v: unknown) => JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? x.toString() : x), 2)

async function main() {
  const [cmd = 'help', ...args] = process.argv.slice(2)
  if (cmd === 'help' || cmd === '--help') return console.log(HELP)
  const net: Net = resolveNet()
  const serviceUrl = process.env.SERVICE_URL ?? `http://localhost:${process.env.PORT ?? 8402}`

  switch (cmd) {
    case 'keys': {
      const dir = secretsDir()
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
      for (const role of ['admin', 'session', 'seller']) {
        const f = path.join(dir, `${net.name}-${role}.priv`)
        if (!fs.existsSync(f)) {
          const k = generatePrivateKey()
          fs.writeFileSync(f, k, { mode: 0o600 })
          fs.writeFileSync(path.join(dir, `${net.name}-${role}.addr`), privateKeyToAccount(k).address)
        }
      }
      return console.log(json(addresses(net)))
    }
    case 'addresses':
      return console.log(json(addresses(net)))
    case 'balances': {
      const pc = createPublicClient({ chain: net.chain, transport: http(net.rpc) })
      const a = addresses(net)
      const out: Record<string, unknown> = {}
      for (const [k, addr] of Object.entries(a) as [string, Address][]) {
        if (!addr.startsWith('0x')) continue
        const [n, t] = await Promise.all([
          pc.getBalance({ address: addr }),
          pc.readContract({ address: net.payToken.address, abi: erc20Abi, functionName: 'balanceOf', args: [addr] }),
        ])
        out[k] = { address: addr, CELO: formatEther(n), [net.payToken.symbol]: formatUnits(t, net.payToken.decimals) }
      }
      return console.log(json({ network: net.label, ...out }))
    }
    case 'quote': {
      const client = altanaClient(net, serviceUrl)
      const signer = adminSigner(net)
      const wallet = await client.createWallet({ signer })
      const p = sessionPolicy(net)
      const register = process.env.REGISTER_SESSION !== 'no'
      const q = await client.quoteGrantSession({
        wallet,
        signer,
        sessionSigner: sessionSigner(net),
        permissions: p.permissions,
        expiry: Math.floor(Date.now() / 1000) + p.expirySeconds,
        register,
      } as never)
      return console.log(json({ network: net.label, register, ...q }))
    }
    case 'grant': {
      const client = altanaClient(net, serviceUrl)
      const signer = adminSigner(net)
      const wallet = await client.createWallet({ signer })
      const p = sessionPolicy(net)
      const register = process.env.REGISTER_SESSION !== 'no'
      const g = await client.grantSession({
        wallet,
        signer,
        sessionSigner: sessionSigner(net),
        permissions: p.permissions,
        expiry: Math.floor(Date.now() / 1000) + p.expirySeconds,
        register,
      } as never)
      saveSession(net, g)
      const session = loadSession(net)
      const ap = await client.approveSignatureChecker({ wallet, signer, session, checker: net.payToken.address })
      const summary = {
        network: net.label,
        wallet: wallet.address,
        sessionKey: session.publicKey,
        grantTx: (g as { transactionHash?: Hex }).transactionHash,
        status: (g as { status?: string }).status,
        legs: (g as { legs?: unknown }).legs,
        agentIdentity: (g as { agentIdentity?: unknown }).agentIdentity,
        approveCheckerTx: ap.transactionHash,
        approveStatus: ap.status,
        policy: { allow: p.permissions.calls, spend: p.permissions.spend, expiry: new Date(session.expiry * 1000).toISOString() },
      }
      return console.log(json(summary))
    }
    case 'revoke': {
      const client = altanaClient(net, serviceUrl)
      const signer = adminSigner(net)
      const wallet = await client.createWallet({ signer })
      const r = await client.revokeSession({ wallet, signer, session: loadSession(net) })
      return console.log(json(r))
    }
    case 'register-8004': {
      const uri = args[0]
      if (!uri) throw new Error('usage: capgate register-8004 <https://…/agent.json>')
      const owner = readAddress(net, 'admin')
      const have = await identityCount(net, owner)
      if (have > 0n && !args.includes('--again')) {
        return console.log(json({ note: `wallet already holds ${have} ERC-8004 identity token(s); pass --again to mint another` }))
      }
      const r = await registerIdentity(net, uri)
      return console.log(json({ network: net.label, tx: net.explorerTx + r.hash, agentId: r.agentId, tag: attributionCode() ?? null }))
    }
    case 'fund-settler': {
      const amount = parseEther(args[0] ?? '')
      if (amount <= 0n || amount > parseEther('0.1')) throw new Error('usage: capgate fund-settler <CELO>, at most 0.1')
      const account = privateKeyToAccount(readKey(net, 'admin'))
      const wallet = createWalletClient({ account, chain: net.chain, transport: http(net.rpc) })
      const hash = await wallet.sendTransaction({ to: readAddress(net, 'seller'), value: amount, data: tagged('0x', attributionCode()), chain: net.chain })
      const rc = await createPublicClient({ chain: net.chain, transport: http(net.rpc) }).waitForTransactionReceipt({ hash })
      return console.log(json({ network: net.label, status: rc.status, tx: net.explorerTx + hash, CELO: formatEther(amount), tag: attributionCode() ?? null }))
    }
    case 'card': {
      const id = args[0] ? BigInt(args[0]) : undefined
      return console.log(
        json(registrationFile({ net, serviceUrl, agentWallet: readAddress(net, 'admin'), payTo: readAddress(net, 'seller'), agentId: id })),
      )
    }
    case 'serve': {
      const apiKey = process.env.X402_API_KEY || undefined
      const port = Number(process.env.PORT ?? 8402)
      const app = createApp({
        net,
        payTo: readAddress(net, 'seller'),
        settlerKey: readKey(net, 'seller'),
        apiKey,
        publicUrl: serviceUrl,
        agentWallet: readAddress(net, 'admin'),
        agentId: process.env.AGENT_ID ? BigInt(process.env.AGENT_ID) : undefined,
      })
      serve({ fetch: app.fetch, port })
      return console.log(json({ listening: `http://localhost:${port}`, ...priceList(net, Boolean(apiKey)) }))
    }
    case 'receipt':
      return console.log(json(await buildReceipt(net, args[0] as Hex)))
    case 'statement': {
      const owner = getAddress(args[0] ?? '')
      const month = args[1] ?? new Date().toISOString().slice(0, 7)
      const max = Number(flag(args, '--max') ?? 25)
      const mode: PayMode = args.includes('--eoa') ? 'eoa' : 'altana'
      const outDir = flag(args, '--out') ?? path.join('runs', 'local', `${net.name}-${month}-${Date.now()}`)
      const only = flag(args, '--hashes')
      const hashes = only ? (only.split(',').filter(Boolean) as Hex[]) : undefined
      const log = await run({ net, owner, month, serviceUrl, max, outDir, mode, hashes })
      return console.log(json({ outDir, ...log }))
    }
    case 'prove': {
      const outDir = flag(args, '--out') ?? path.join('runs', 'local', `prove-${Date.now()}`)
      const rows = await prove(net, outDir)
      return console.log(json({ outDir, passed: rows.filter((r) => r.ok).length, of: rows.length, rows }))
    }
    case 'hashes':
      return console.log(json(await transferHashes(net, getAddress(args[0] ?? ''), args[1] ?? '', Number(flag(args, '--max') ?? 25))))
    case 'verify-tag': {
      const pc = createPublicClient({ chain: net.chain, transport: http(net.rpc) })
      const viaSdk = await verifyTx({ client: pc as never, hash: args[0] as Hex })
      // Altana relays wrap the call, so also read the last ERC-8021 marker in the raw input.
      const tx = await pc.getTransaction({ hash: args[0] as Hex })
      return console.log(json({ verifyTx: viaSdk, inInput: attributionOf(tx.input) }))
    }
    default:
      console.log(HELP)
      process.exitCode = 1
  }
}

function addresses(net: Net) {
  const safe = (r: 'admin' | 'session' | 'seller') => {
    try {
      return readAddress(net, r)
    } catch {
      return 'missing (run capgate keys)'
    }
  }
  return {
    network: net.label,
    agentWallet: safe('admin'),
    sessionKey: safe('session'),
    payTo: safe('seller'),
    dailyCap: `${formatUnits(POLICY.dailyCap, net.payToken.decimals)} ${net.payToken.symbol}`,
  }
}

main().catch((e) => {
  console.error('error:', (e as Error).message)
  process.exitCode = 1
})
