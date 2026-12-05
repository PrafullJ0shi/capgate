# Mainnet

Mainnet is locked in code. Every command refuses `CAPGATE_NETWORK=mainnet` unless both are set:

```bash
CAPGATE_ALLOW_MAINNET=yes
ATTRIBUTION_CODE=<the Loops House tag>   # lowercase letters, digits, underscores
```

so no mainnet transaction can leave without the hackathon's ERC-8021 attribution tag.

## Wallet and funding

The mainnet agent wallet is a dedicated address funded only from the two hackathon faucets:
0.25 CELO and 0.10 USD₮. No other funds.

## What the Altana grant costs on mainnet (measured, nothing sent)

`quoteGrantSession` on Celo mainnet, 5 Dec 2026 ([data/altana-quote-mainnet.json](data/altana-quote-mainnet.json)):

| Grant | CELO needed |
| --- | --- |
| Session key registered in the KeyStore | about 25.16 |
| Session key not registered (`REGISTER_SESSION=no`) | about 12.58 |

The KeyStore registration fee is priced at USD 0.50 through the CELO/USD oracle and charged in
CELO, once for the admin key on a wallet's first admin action and once more for a registered
session key, plus 10% headroom that is refunded. The faucet gives 0.25 CELO, so **the Altana
session cannot be granted on mainnet with faucet funds alone.** On testnet the same grant needs
0.24 to 0.48 S-CELO.

## What can run on mainnet with faucet funds

| Step | Cost | Command |
| --- | --- | --- |
| ERC-8004 registration from the agent wallet, tagged | gas only, well under 0.25 CELO | `capgate register-8004 <https://…/mainnet.json>` |
| x402 receipt sales settled by x402.celo.org | none for buyer or seller (facilitator credits) | `capgate serve` with `X402_API_KEY` |
| Agent paying receipts with the wallet key (`--eoa`), until the Altana grant is funded | 0.001 USD₮ per receipt | `capgate statement <owner> <month> --eoa` |

x402 payments carry no attribution tag yet; the hackathon counts them through the PayTo
address registered at sign-up. The seller PayTo address is `capgate addresses` → `payTo`.

## Order once the tag arrives

1. `capgate addresses` and `capgate balances` on mainnet: faucet funds arrived.
2. `capgate register-8004 https://prafullj0shi.github.io/capgate/agent/mainnet.json`
3. Put the returned `agentId` into `docs/agent/mainnet.json` and push.
4. `capgate serve` with `X402_API_KEY` from the seller wallet, behind a public HTTPS URL.
5. Run the agent for a real person's wallet and month.
