import { describe, expect, it } from 'vitest'
import { encodeAbiParameters, pad, type Hex, type Log } from 'viem'
import { toDataSuffix } from '@celo/attribution-tags'
import { attributionOf, decodeTransfers } from '../src/service/receipt.js'

const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const A = '0x1111111111111111111111111111111111111111'
const B = '0x2222222222222222222222222222222222222222'
const TOKEN = '0x01C5C0122039549AD1493B8220cABEdD739BC44E'

function log(topics: Hex[], data: Hex): Log {
  return { address: TOKEN, topics, data } as unknown as Log
}

describe('decodeTransfers', () => {
  it('reads an ERC-20 transfer with the token decimals', () => {
    const l = log([TRANSFER, pad(A), pad(B)], encodeAbiParameters([{ type: 'uint256' }], [1500n]))
    const t = decodeTransfers([l], () => ({ symbol: 'USDC', decimals: 6 }))
    expect(t).toHaveLength(1)
    expect(t[0]).toMatchObject({ symbol: 'USDC', amount: '0.0015', raw: '1500' })
    expect(t[0]!.from.toLowerCase()).toBe(A)
  })
  it('skips ERC-721 transfers (4 topics) and unrelated logs', () => {
    const nft = log([TRANSFER, pad(A), pad(B), pad('0x01')], '0x')
    const other = log([pad('0x1234'), pad(A), pad(B)], '0x')
    expect(decodeTransfers([nft, other], () => ({ symbol: 'X', decimals: 18 }))).toEqual([])
  })
})

describe('attributionOf', () => {
  it('reads an ERC-8021 code at the end of calldata', () => {
    const data = ('0xa9059cbb' + '00'.repeat(64) + (toDataSuffix('celo_ab12') as string).slice(2)) as Hex
    expect(attributionOf(data)).toEqual(['celo_ab12'])
  })
  it('returns nothing for untagged data', () => {
    expect(attributionOf('0xa9059cbb')).toEqual([])
  })
})
