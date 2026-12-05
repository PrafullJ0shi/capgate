# Preregistration: testnet proof rows

Committed before the testnet run. The run is `capgate prove` on Celo Sepolia, after `capgate grant`.

Session policy granted by the owner:

| Rule | Value |
| --- | --- |
| Allowed contract (only one) | testnet USDC `0x01C5C0122039549AD1493B8220cABEdD739BC44E` |
| Daily cap on USDC | 0.02 USDC per UTC day |
| Daily cap on CELO (relay fees only) | 0.3 S-CELO per UTC day (see amendment) |
| Expiry | 3 days after the grant |
| Receipt price | 0.001 USDC |

| Row | Action | Expected | Enforced where |
| --- | --- | --- | --- |
| R1 | session sends 0.001 USDC to the seller | allowed | Altana account (on chain) |
| R2 | session calls the ERC-8004 registry | refused | Altana account (on chain) |
| R3 | session sends 0.05 USDC | refused | Altana account (on chain) |
| R4 | agent buys receipts over x402 | exactly 19 paid (0.02 cap minus R1) | SDK sums account record and signed x402 payments |
| R5 | the 20th receipt | refused, nothing signed | SDK, before signing |
| R6 | owner revokes the session | allowed, one call | Altana account and KeyStore |
| R7 | revoked session sends 0.001 USDC | refused | Altana account (on chain) |

Honest limit: an x402 payment is a signature the seller settles, so the account never sees its
amount. The x402 part of the cap (R4, R5) is enforced by the Altana SDK before it signs, not by a
contract. R1 to R3, R6 and R7 are enforced on chain.

Pass rule: every row matches. Any miss is reported as it happened in `docs/EVIDENCE.md`.

## Amendment, 5 Dec 2026, before the run

A read-only relay quote on Celo Sepolia priced the grant's relay fee at about 0.66 S-CELO
(about 1.0 test USDC), so a session transaction's relay fee is expected near 0.05 to 0.1 S-CELO.
The CELO cap for the session's relay fees was raised from 0.05 to 0.3 S-CELO per day so that R1
can pay its fee. Session transactions pay relay fees in CELO, so the USDC cap and the expected
values of R1 to R7 are unchanged. Owner actions (grant, approve, revoke) let the relay pick the
fee token. No row has been run before this amendment.
