# Design

Applies to the README banner, the figures in `docs/assets/` and the live page `docs/index.html`.

## Intent

A plain record of what an agent was allowed to spend and what it actually spent. It should read
like a bank statement or a lab notebook: numbers first, explained in short sentences. Nothing on
the page should look like marketing.

## Type

- Headings and body: **Source Serif** (Source Serif 4 on the web page, Source Serif Pro in the PNG figures), weights 400 and 600.
- Numbers, addresses, hashes, code: **IBM Plex Mono**, weight 400.
- No other fonts. Not Inter, Roboto or Space Grotesk.

## Colour

| Role | Light | Dark |
| --- | --- | --- |
| Background | `#FBFAF7` | `#16181B` |
| Text | `#1D1F22` | `#E6E4DF` |
| Muted text, rules | `#6B6F76` | `#9AA0A6` |
| Accent (one only) | `#2F6B4F` | `#6FBF94` |

The accent marks links, the cap line in charts and "allowed" results. Refusals are shown in the
text colour with the word "refused", not in red. No gradients, glows, shadows or emoji.

## Layout

- One column, max 72 characters per line for prose, tables may run wider.
- Tables carry the evidence: every number links to the transaction or file it came from.
- Charts follow Tufte: no chart junk, no 3D, direct labels instead of legends, thin rules.
- Light and dark versions of every image, switched with `prefers-color-scheme`.

## Words

Short, factual sentences. Say "testnet" or "mainnet" on every figure. Say what was not tested.
