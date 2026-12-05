import { describe, expect, it } from 'vitest'
import { registrationFile } from '../src/service/agentcard.js'
import { NETS } from '../src/config.js'
import { HASH_RE } from '../src/service/server.js'

const W = '0x65bBE1E267250D77F0424705B30484aEF3523F82'
const P = '0x6DB68fC9b2d3A36d27152eC05caf6E6adDebA760'

describe('ERC-8004 registration file', () => {
  it('has no registrations before the id is known', () => {
    const f = registrationFile({ net: NETS.testnet, serviceUrl: 'https://x.example/', agentWallet: W, payTo: P })
    expect(f.registrations).toBeUndefined()
    expect(f.x402Support).toBe(true)
    expect(JSON.stringify(f.services)).toContain('https://x.example/receipt/{txHash}')
  })
  it('names the registry on the right chain once registered', () => {
    const f = registrationFile({ net: NETS.mainnet, serviceUrl: 'https://x.example', agentWallet: W, payTo: P, agentId: 42n })
    expect(f.registrations).toEqual([{ agentId: 42, agentRegistry: 'eip155:42220:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432' }])
  })
})

describe('hash check', () => {
  it('accepts 32-byte hashes only', () => {
    expect(HASH_RE.test('0x' + 'a'.repeat(64))).toBe(true)
    expect(HASH_RE.test('0x' + 'a'.repeat(63))).toBe(false)
    expect(HASH_RE.test('hello')).toBe(false)
  })
})
