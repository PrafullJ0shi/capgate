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

## Testnet proof rows (Celo Sepolia, 5 Dec 2026)

`capgate grant` then `capgate prove`, with `ATTRIBUTION_CODE=celo_22e00bf7221f`. All 7
preregistered rows matched ([PREREGISTRATION.md](../PREREGISTRATION.md),
[data/testnet-proof](data/testnet-proof)).

Agent wallet (Altana, EIP-7702): [0x65bBE1E267250D77F0424705B30484aEF3523F82](https://celo-sepolia.blockscout.com/address/0x65bBE1E267250D77F0424705B30484aEF3523F82)
Seller (payTo): [0x6DB68fC9b2d3A36d27152eC05caf6E6adDebA760](https://celo-sepolia.blockscout.com/address/0x6DB68fC9b2d3A36d27152eC05caf6E6adDebA760), USDC balance after the run: 0.020 (R1 0.001 + 19 receipts at 0.001).

| Step | Transaction |
| --- | --- |
| Grant session (account authorization and KeyStore entry, one transaction) | [0x366d2605…043d](https://celo-sepolia.blockscout.com/tx/0x366d2605628becb53d3b0035b3cc763422c2e945c8b2f67df0b921956e9b043d) |
| Approve USDC as the session's ERC-1271 signature checker | [0x0e57e7f5…5b9a](https://celo-sepolia.blockscout.com/tx/0x0e57e7f51a2d8b39f2d1999210d6c92f68584d62d3f7e92497067c1610f85b9a) |
| ERC-8004 identity | registered for the wallet by the Altana SDK after its first admin action (`balanceOf` = 1 on registry 0x8004A818…BD9e) |

| Row | Action | Expected | Got | Evidence |
| --- | --- | --- | --- | --- |
| R1 | session sends 0.001 USDC to the seller (allowlisted token, inside cap) | allowed | allowed | [0x8a94f7d5…cf76](https://celo-sepolia.blockscout.com/tx/0x8a94f7d5e8943c0f3a1c7c4e92737da60ffcb2e2ce71cc5562d528062f1fcf76) |
| R2 | session calls the ERC-8004 registry (not on the allowlist) | refused | refused | call_not_permitted: This session key is not allowed to make this call. Grant a new session key that allows it, as permissions cannot be widened. |
| R3 | session sends 0.05 USDC (over the 0.02 daily cap) | refused | refused | spend_limit_exceeded: This session key's spending limit does not cover this in USDC. Grant a new session key with a higher limit, as limits cannot be raised. |
| R4 | agent buys receipts over x402: expect 19 paid inside the cap | allowed | allowed | 19 paid; settlements in agent/run.json |
| R5 | next receipt would pass the cap: nothing is signed | refused | refused | daily spend cap reached; nothing more was signed |
| R6 | owner revokes the session key (one call) | allowed | allowed | [0x7719a67d…e5c6](https://celo-sepolia.blockscout.com/tx/0x7719a67d741432d7c3a1c59c6135722471ffbe07ac96eff1ecbcf12e56ebe5c6) |
| R7 | revoked session sends 0.001 USDC | refused | refused | unknown: Key hash 0x3e79317cc4d34398e5499688a0967b7b396c102d64a523c8d23fd4ea0a80733c is unknown. Try again; the debug log has the whole failure. |

R1 carries the attribution tag: `capgate verify-tag` reads `altana,celo_22e00bf7221f` from it.
Owner actions (grant, approve, revoke) go through Altana's own calls, which the SDK does not tag.

What the refusals show, stated plainly: R2, R3 and R7 were refused before any transaction was
mined. The Altana SDK and relay checked the session's on-chain permissions and stopped them
(`call_not_permitted`, `spend_limit_exceeded`, unknown key after revoke). This run does not
include a mined transaction that reverted on chain. R5 is the SDK's x402 cap check: it signed
nothing for the 20th receipt.

x402 settlements for R4 (seller key settled each EIP-3009 transfer; 0.001 USDC each):

1. [0xdfd5fcb60a1b6bc576a2d900fc57d88ed6e8e231227a17c946eba47f0523840f](https://celo-sepolia.blockscout.com/tx/0xdfd5fcb60a1b6bc576a2d900fc57d88ed6e8e231227a17c946eba47f0523840f) (receipt for `0x8a94f7d5…`)
2. [0x73081f42a99be094b5c799c162098b8040ecc09f3c3cd9f594070bf574823ecc](https://celo-sepolia.blockscout.com/tx/0x73081f42a99be094b5c799c162098b8040ecc09f3c3cd9f594070bf574823ecc) (receipt for `0x0e57e7f5…`)
3. [0xe3892ffde67b9bb01357c4a4f3d7d4d98aae0be2eb63ed4e5d126ac34f01327d](https://celo-sepolia.blockscout.com/tx/0xe3892ffde67b9bb01357c4a4f3d7d4d98aae0be2eb63ed4e5d126ac34f01327d) (receipt for `0xe1cc6000…`)
4. [0x81df946804369a888836654ef39b19712b3b629dffeff56022de9fc0b1e50763](https://celo-sepolia.blockscout.com/tx/0x81df946804369a888836654ef39b19712b3b629dffeff56022de9fc0b1e50763) (receipt for `0x366d2605…`)
5. [0x45da99cac95d300fb9c0ada6a5fb6d70aea196f1a9c271eafe7cce5c50d7197f](https://celo-sepolia.blockscout.com/tx/0x45da99cac95d300fb9c0ada6a5fb6d70aea196f1a9c271eafe7cce5c50d7197f) (receipt for `0xfe5ca7d0…`)
6. [0x449b52074e940924016e79316de9f57ed90afae4de4fb3c23ffae7a79bb7e2c8](https://celo-sepolia.blockscout.com/tx/0x449b52074e940924016e79316de9f57ed90afae4de4fb3c23ffae7a79bb7e2c8) (receipt for `0x13b2533d…`)
7. [0x75efb35c3c8a347d796048adad5c2647bb37ea422ad49e6921a6057e6c8bfe43](https://celo-sepolia.blockscout.com/tx/0x75efb35c3c8a347d796048adad5c2647bb37ea422ad49e6921a6057e6c8bfe43) (receipt for `0xd71151be…`)
8. [0x233b5cea7355d9976079aef100d3decc57d95ad0713a13b451cc147c9b3c009a](https://celo-sepolia.blockscout.com/tx/0x233b5cea7355d9976079aef100d3decc57d95ad0713a13b451cc147c9b3c009a) (receipt for `0xb8819fe6…`)
9. [0x6000d7df9385faba0a3cedb1b532ee28ab000b1d49b15aabb7021f85550709f9](https://celo-sepolia.blockscout.com/tx/0x6000d7df9385faba0a3cedb1b532ee28ab000b1d49b15aabb7021f85550709f9) (receipt for `0xc3c2a0a0…`)
10. [0x45725618f825b0c0ff3549a1ff65dc96e323f66a86b52ddc9a46eec629c233c4](https://celo-sepolia.blockscout.com/tx/0x45725618f825b0c0ff3549a1ff65dc96e323f66a86b52ddc9a46eec629c233c4) (receipt for `0xcdc2422d…`)
11. [0x6a7710b597150d480dc9c48cda9f7cb3a6284426a30d5be12c1a44ca6a9eebef](https://celo-sepolia.blockscout.com/tx/0x6a7710b597150d480dc9c48cda9f7cb3a6284426a30d5be12c1a44ca6a9eebef) (receipt for `0xfdf25cff…`)
12. [0xa0d2286e10252288e78617a0561767a1153bfb397b55041ca315b012d54c0331](https://celo-sepolia.blockscout.com/tx/0xa0d2286e10252288e78617a0561767a1153bfb397b55041ca315b012d54c0331) (receipt for `0x3368dc34…`)
13. [0xd24c2a7f554175c5b4ab34243ab8951236392087d16c5fdd7b5e0f108b9dae6b](https://celo-sepolia.blockscout.com/tx/0xd24c2a7f554175c5b4ab34243ab8951236392087d16c5fdd7b5e0f108b9dae6b) (receipt for `0xd6c0fb0b…`)
14. [0x662b5f5ecdca38559082891eea76e641a965ab306aa9b6758e61bf2b1e8c8c82](https://celo-sepolia.blockscout.com/tx/0x662b5f5ecdca38559082891eea76e641a965ab306aa9b6758e61bf2b1e8c8c82) (receipt for `0xadc35dd9…`)
15. [0xaa261e32ee9d5e5fa5907b5e0c15ad8767f453baf2ae67c158e1a67f9f968ca0](https://celo-sepolia.blockscout.com/tx/0xaa261e32ee9d5e5fa5907b5e0c15ad8767f453baf2ae67c158e1a67f9f968ca0) (receipt for `0x0e825a60…`)
16. [0x43333d699d2d568ea6ea39400aa2b1e525fed59799610b084b7f1978598ed956](https://celo-sepolia.blockscout.com/tx/0x43333d699d2d568ea6ea39400aa2b1e525fed59799610b084b7f1978598ed956) (receipt for `0xf15d95f3…`)
17. [0x7b25365defc4599796e99d3daec2556f6a0a6e5586bb7489e20ce13e5f2391cb](https://celo-sepolia.blockscout.com/tx/0x7b25365defc4599796e99d3daec2556f6a0a6e5586bb7489e20ce13e5f2391cb) (receipt for `0x69fc86aa…`)
18. [0x8511e68010952fb8b6dfdabb6b4f4ed32753f867413929d1394914adc5d6228e](https://celo-sepolia.blockscout.com/tx/0x8511e68010952fb8b6dfdabb6b4f4ed32753f867413929d1394914adc5d6228e) (receipt for `0x0b943a2f…`)
19. [0x2c47b8a66b603398b7e5d2098a7747a2fe31d031b51944ddc3117b41af5d01be](https://celo-sepolia.blockscout.com/tx/0x2c47b8a66b603398b7e5d2098a7747a2fe31d031b51944ddc3117b41af5d01be) (receipt for `0x94619f72…`)
