import { describe, expect, it } from 'vitest'
import { linesFor, toCsv, totals } from '../src/agent/statement.js'
import type { Receipt } from '../src/service/receipt.js'

const ME = '0xAaAaAaAaAaAaAaAaAaAaAaAaAaAaAaAaAaAaAaAa'
const SHOP = '0xBbBbBbBbBbBbBbBbBbBbBbBbBbBbBbBbBbBbBbBb'

const r = (hash: string, time: string, from: string, to: string, amount: string, txFrom = from, tags: string[] = []): Receipt => ({
  network: 'test',
  hash: hash as `0x${string}`,
  status: 'success',
  block: 1,
  time,
  from: txFrom as `0x${string}`,
  to: null,
  nativeValue: '0',
  fee: { amount: '0.001', currency: 'CELO' },
  transfers: [{ token: SHOP as `0x${string}`, symbol: 'USDT', from: from as `0x${string}`, to: to as `0x${string}`, amount, raw: '0' }],
  attribution: tags,
})

describe('statement', () => {
  const receipts = [
    r('0x02', '2026-12-03T00:00:00Z', ME, SHOP, '0.25', ME, ['celo_ab12']),
    r('0x01', '2026-12-01T00:00:00Z', SHOP, ME, '1.5'),
    r('0x03', '2026-12-04T00:00:00Z', SHOP, '0xCcCcCcCcCcCcCcCcCcCcCcCcCcCcCcCcCcCcCcCc', '9'),
  ]
  it('keeps only transfers that touch the owner, oldest first', () => {
    const l = linesFor(ME.toLowerCase(), receipts)
    expect(l.map((x) => x.hash)).toEqual(['0x01', '0x02'])
    expect(l[0]!.direction).toBe('in')
    expect(l[1]!.direction).toBe('out')
    expect(l[1]!.fee).toBe('0.001 CELO')
    expect(l[0]!.fee).toBe('')
    expect(l[1]!.tags).toBe('celo_ab12')
  })
  it('totals without floating point error', () => {
    const l = linesFor(ME, [r('0x1', 't1', SHOP, ME, '0.1'), r('0x2', 't2', SHOP, ME, '0.2'), r('0x3', 't3', ME, SHOP, '0.05')])
    expect(totals(l)).toEqual({ USDT: { in: '0.3', out: '0.05' } })
  })
  it('writes a CSV with a header and escapes commas', () => {
    const csv = toCsv([{ time: 't', direction: 'in', token: 'A,B', amount: '1', counterparty: 'x', hash: 'h', fee: '', tags: '' }])
    expect(csv.split('\n')[0]).toBe('time,direction,token,amount,counterparty,tx_hash,network_fee,attribution_tags')
    expect(csv).toContain('"A,B"')
  })
})
