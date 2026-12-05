/**
 * Turns paid receipts into a monthly statement for one wallet. Pure functions.
 */
import type { Receipt } from '../service/receipt.js'

export type Line = {
  time: string
  direction: 'in' | 'out'
  token: string
  amount: string
  counterparty: string
  hash: string
  fee: string
  tags: string
}

/** One line per stablecoin transfer that touches `owner`. Fees are shown on outgoing lines only. */
export function linesFor(owner: string, receipts: readonly Receipt[]): Line[] {
  const me = owner.toLowerCase()
  const out: Line[] = []
  for (const r of receipts) {
    for (const t of r.transfers) {
      const from = t.from.toLowerCase()
      const to = t.to.toLowerCase()
      if (from !== me && to !== me) continue
      const direction = from === me ? 'out' : 'in'
      out.push({
        time: r.time,
        direction,
        token: t.symbol,
        amount: t.amount,
        counterparty: direction === 'out' ? t.to : t.from,
        hash: r.hash,
        fee: direction === 'out' && r.from.toLowerCase() === me ? `${r.fee.amount} ${r.fee.currency}` : '',
        tags: r.attribution.join(' '),
      })
    }
  }
  return out.sort((a, b) => a.time.localeCompare(b.time))
}

/** Totals per token, as decimal strings, without floating point. */
export function totals(lines: readonly Line[]): Record<string, { in: string; out: string }> {
  const acc: Record<string, { in: bigint; out: bigint; scale: number }> = {}
  for (const l of lines) {
    const [whole, frac = ''] = l.amount.split('.')
    const scale = Math.max(acc[l.token]?.scale ?? 0, frac.length)
    const cur = acc[l.token] ?? { in: 0n, out: 0n, scale }
    const rescale = (v: bigint, from: number) => v * 10n ** BigInt(scale - from)
    cur.in = rescale(cur.in, cur.scale)
    cur.out = rescale(cur.out, cur.scale)
    cur.scale = scale
    const v = BigInt((whole ?? '0') + frac.padEnd(scale, '0'))
    if (l.direction === 'in') cur.in += v
    else cur.out += v
    acc[l.token] = cur
  }
  const fmt = (v: bigint, s: number) => {
    if (s === 0) return v.toString()
    const str = v.toString().padStart(s + 1, '0')
    return `${str.slice(0, -s)}.${str.slice(-s)}`.replace(/\.?0+$/, '')
  }
  return Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, { in: fmt(v.in, v.scale), out: fmt(v.out, v.scale) }]))
}

const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)

export function toCsv(lines: readonly Line[]): string {
  const head = ['time', 'direction', 'token', 'amount', 'counterparty', 'tx_hash', 'network_fee', 'attribution_tags']
  const rows = lines.map((l) => [l.time, l.direction, l.token, l.amount, l.counterparty, l.hash, l.fee, l.tags].map(esc).join(','))
  return [head.join(','), ...rows].join('\n') + '\n'
}
