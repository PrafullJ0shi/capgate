# Changelog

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
