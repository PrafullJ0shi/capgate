# Changelog

## 0.1.2 - 2026-12-05

- First Celo mainnet run with faucet funds only: ERC-8004 agentId 10272 (tagged), three paid x402
  receipts of 0.001 USD₮, one refused for settler gas. Hashes in docs/EVIDENCE.md.
- `fund-settler <CELO>`: tagged gas transfer from the agent wallet to the seller's settler key (max 0.1).
- `statement --hashes h1,h2` to buy receipts for chosen transactions.
- `CAPGATE_RPC` to point any command at another node, such as an anvil fork for a dry run.

## 0.1.1 - 2026-12-05

- Testnet proof run on Celo Sepolia: 7 of 7 preregistered rows, tx hashes in docs/EVIDENCE.md.
- `verify-tag` also reads the tag from relayed transaction input.
- Testnet relay-fee cap raised to 0.3 S-CELO per day (amendment in PREREGISTRATION.md).

## 0.1.0 - 2026-12-05

- Receipt service: `GET /receipt/{txHash}` for 0.001 USDC (testnet) or USD₮ (mainnet) over x402,
  settled by x402.celo.org or by the seller key.
- Bookkeeping agent: monthly statement CSV from a wallet's transfers, one paid receipt per
  transaction, stops at the session's daily cap.
- Altana smart agentic wallet: session key limited to the pay token contract, 0.02 per day,
  3-day expiry, revocable in one call.
- ERC-8004 registration script and registration file.
- Mainnet lock with a required ERC-8021 attribution code.
- 18 unit tests and a local fork end-to-end check.
