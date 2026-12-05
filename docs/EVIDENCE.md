# Evidence

Only results that were run are listed here.

## Local fork check (5 Dec 2026)

`npm run e2e:fork` against an anvil fork of Celo Sepolia, throwaway keys:
6 of 6 rows passed ([data/e2e-fork.json](data/e2e-fork.json)).

| Row | Expected | Got |
| --- | --- | --- |
| malformed hash | 400, no charge | 400 |
| hash not on chain | 404, no charge | 404 |
| no payment header | 402 challenge | 402 |
| paid request (`@x402/fetch`, EIP-3009) | 200 | 200 |
| receipt matches the asked hash | yes | yes |
| seller balance change on the fork | +0.001 USDC | +0.001 USDC |

The settlement in this check landed on the local fork only, so it has no explorer link.

## Altana grant cost (read-only quotes, 5 Dec 2026)

- Celo mainnet: about 25.16 CELO with session registration, 12.58 CELO without
  ([data/altana-quote-mainnet.json](data/altana-quote-mainnet.json)).
- Celo Sepolia: about 0.48 S-CELO with session registration, 0.24 without
  ([data/altana-quote-testnet.json](data/altana-quote-testnet.json)).

## Testnet proof rows

Not run yet. Waiting for S-CELO and testnet USDC on the agent wallet.
