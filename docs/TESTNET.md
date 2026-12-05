# Testnet run (Celo Sepolia)

Everything here uses Celo Sepolia (chain 11142220). Keys live outside the repository.

## 1. Keys

```bash
# PowerShell: $env:CAPGATE_SECRETS_DIR="$HOME\.capgate"
export CAPGATE_SECRETS_DIR="$HOME/.capgate"
node bin/capgate.mjs keys
```

This writes `testnet-admin`, `testnet-session` and `testnet-seller` keys (`.priv`, never printed)
and prints the public addresses. The admin address is also the Altana wallet address (EIP-7702).

## 2. Test funds

| What | Where | Send to | How much is needed |
| --- | --- | --- | --- |
| S-CELO | https://faucet.celo.org/celo-sepolia | agent wallet (admin address) | about 0.6 (KeyStore fee 0.48 with session registration, 0.24 without, plus relay fees) |
| USDC | https://faucet.circle.com (network: Celo Sepolia) | agent wallet (admin address) | 0.05 is enough for the proof rows |

Check with `node bin/capgate.mjs balances`. `node bin/capgate.mjs quote` shows the exact amount
the grant will need, without sending anything.

## 3. Grant the session

```bash
node bin/capgate.mjs grant
```

The owner grants the agent's session key: only the USDC contract, 0.02 USDC per UTC day, 3-day
expiry. The same call approves USDC as the session's ERC-1271 signature checker so x402 payments
on the EIP-3009 rail verify. The Altana SDK also registers the wallet on the ERC-8004 identity
registry after its first admin action. Set `REGISTER_SESSION=no` to skip the KeyStore entry for
the session key (half the fee; the key still works, but KeyStore readers will not see it).

## 4. Run the service and the agent

```bash
node bin/capgate.mjs serve                      # terminal 1, port 8402
node bin/capgate.mjs statement <wallet> 2026-12 # terminal 2
```

Without `X402_API_KEY` the seller key settles payments itself and needs a little S-CELO for gas.
With a key from https://x402.celo.org, Celo's facilitator settles and pays the gas.

## 5. Proof rows

```bash
node bin/capgate.mjs prove --out runs/testnet
```

Runs the rows in [PREREGISTRATION.md](../PREREGISTRATION.md) and writes `rows.json` plus the
agent's `run.json` and `statement.csv`. Copy the results into [EVIDENCE.md](EVIDENCE.md).

## Local check without any network funds

```bash
anvil --fork-url https://forno.celo-sepolia.celo-testnet.org --port 8547
npm run e2e:fork
```

Pays for one receipt with a throwaway key on a local fork. Result: [data/e2e-fork.json](data/e2e-fork.json).
