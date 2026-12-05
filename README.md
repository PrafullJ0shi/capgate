<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.png">
  <img alt="capgate: an agent that pays per request on Celo, inside limits its owner set" src="docs/assets/banner-light.png">
</picture>

[![unit tests](https://img.shields.io/badge/unit_tests-18_passing-2F6B4F)](test)
[![testnet proof](https://img.shields.io/badge/testnet_proof-7%2F7_rows-2F6B4F)](docs/EVIDENCE.md)
[![fork check](https://img.shields.io/badge/fork_e2e-6%2F6-2F6B4F)](docs/data/e2e-fork.json)
[![license](https://img.shields.io/badge/license-MIT-5B6066)](LICENSE)

capgate is a bookkeeping agent for Celo. Give it a wallet and a month; it lists the wallet's
stablecoin transfers, buys a receipt for each one from a pay-per-request service over x402, and
writes a statement CSV. It pays from an Altana smart agentic wallet through a session key the
owner granted: the key may call only the stablecoin contract, may spend at most 0.02 per UTC day,
and expires after three days. The owner can revoke it in one call.

Live page: https://prafullj0shi.github.io/capgate/

## What it does

| Part | What it is |
| --- | --- |
| Receipt service | `GET /receipt/{txHash}` for 0.001 USDC (testnet) or USD₮ (mainnet), paid over x402 (EIP-3009). The receipt is built before payment is asked, so a hash that is not on chain costs nothing. |
| Agent | `capgate statement <wallet> <YYYY-MM>`: one paid receipt per transaction, then `statement.csv` and `run.json` with every settlement hash. Stops when the daily cap is reached. |
| Session policy | Altana session key: allowlist = the pay token only, daily cap, 3-day expiry, revocable. Enforced by the Altana account on chain for transactions; for x402 payments the SDK checks the cap before it signs. |
| Identity | ERC-8004 registration from the agent wallet; registration file in [docs/agent](docs/agent). |
| Attribution | Every mainnet transaction carries the ERC-8021 tag from `ATTRIBUTION_CODE`; mainnet commands refuse to run without it. |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/architecture-dark.png">
  <img alt="The owner grants a capped session on the Altana account; the agent holds only the session key and pays the x402 receipt service; the wallet is registered on ERC-8004." src="docs/assets/architecture-light.png">
</picture>

## Results so far

- Local fork of Celo Sepolia: 6 of 6 service checks passed, including a paid request that moved
  exactly 0.001 USDC to the seller ([evidence](docs/EVIDENCE.md)).
- Altana grant cost, read-only quotes: about 0.24 to 0.48 S-CELO on testnet, about 12.58 to 25.16
  CELO on mainnet ([docs/MAINNET.md](docs/MAINNET.md)).
- Celo Sepolia, 5 Dec 2026: 7 of 7 preregistered rows matched. The session sent 0.001 USDC
  inside its policy, was stopped calling a contract off its allowlist and sending over its cap,
  bought exactly 19 receipts over x402 before the cap stopped it, and could not act after the
  owner revoked it in one transaction ([evidence with every tx hash](docs/EVIDENCE.md)).

## Install

Needs Node 22 or newer. The same commands work in PowerShell on Windows and in bash.

```bash
git clone https://github.com/PrafullJ0shi/capgate
cd capgate
npm install
npm test
node bin/capgate.mjs help
```

Keys are kept outside the repository, in `CAPGATE_SECRETS_DIR` (default `~/.capgate`).

```powershell
$env:CAPGATE_SECRETS_DIR = "$HOME\.capgate"
node bin/capgate.mjs keys
```

Then follow [docs/TESTNET.md](docs/TESTNET.md) for faucets, the grant, the service and the agent.

## Commands

| Command | What it does |
| --- | --- |
| `keys`, `addresses`, `balances` | create keys if missing, show public addresses and balances |
| `quote` | cost of the Altana grant, nothing sent |
| `grant` / `revoke` | owner grants or revokes the agent's session key |
| `register-8004 <uri>` | register the agent wallet on ERC-8004, tagged |
| `serve` | run the x402 receipt service |
| `statement <wallet> <month> [--eoa]` | run the agent |
| `prove` | testnet only: the preregistered allow/refuse rows |
| `receipt <hash>`, `verify-tag <hash>` | free local receipt; read a transaction's attribution codes |

## Repository

| Path | Contents |
| --- | --- |
| `src/service/` | receipt builder, x402 service, ERC-8004 registration file |
| `src/agent/` | agent loop and statement builder |
| `src/wallet.ts` | Altana client, session policy, session storage |
| `src/config.ts` | networks, tokens, mainnet lock |
| `test/` | 18 unit tests (vitest) |
| `scripts/` | fork end-to-end check, figure drawing |
| `docs/` | [testnet](docs/TESTNET.md), [mainnet](docs/MAINNET.md), [x402 setup](docs/X402.md), [evidence](docs/EVIDENCE.md), [roadmap](docs/ROADMAP.md), live page |

## Not tested yet

- A mined transaction that reverts on chain: the refusals in the testnet run were stopped by the
  Altana SDK and relay before inclusion.
- Any mainnet Altana transaction. The Altana KeyStore fee on mainnet is far above the 0.25 CELO the
  hackathon faucet gives, so the mainnet session is not funded. On mainnet the agent is registered on
  ERC-8004 (agentId 10272) and bought 3 receipts for 0.001 USD₮ each from its own key, with faucet
  funds only ([evidence](docs/EVIDENCE.md)).
- A public host for the receipt service.

## Notes

Testnet references (Celo Sepolia) are kept next to the mainnet settings in `src/config.ts`.
Built with AI-assisted coding; every number in this README comes from a file in `docs/data` or
a command in this repository. MIT licence.
