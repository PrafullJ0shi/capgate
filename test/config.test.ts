import { describe, expect, it } from 'vitest'
import { isValidCode, resolveNet, NETS, POLICY, RECEIPT_PRICE } from '../src/config.js'

describe('network guard', () => {
  it('defaults to testnet', () => {
    expect(resolveNet({}).name).toBe('testnet')
  })
  it('refuses mainnet without the explicit unlock', () => {
    expect(() => resolveNet({ CAPGATE_NETWORK: 'mainnet', ATTRIBUTION_CODE: 'abc' })).toThrow(/locked/)
  })
  it('refuses mainnet without an attribution code', () => {
    expect(() => resolveNet({ CAPGATE_NETWORK: 'mainnet', CAPGATE_ALLOW_MAINNET: 'yes' })).toThrow(/ATTRIBUTION_CODE/)
  })
  it('allows mainnet with unlock and a valid code', () => {
    expect(resolveNet({ CAPGATE_NETWORK: 'mainnet', CAPGATE_ALLOW_MAINNET: 'yes', ATTRIBUTION_CODE: 'celo_ab12' }).name).toBe('mainnet')
  })
  it('rejects malformed codes', () => {
    expect(isValidCode('Celo-Tag')).toBe(false)
    expect(isValidCode('a'.repeat(33))).toBe(false)
    expect(isValidCode('celo_b7k3p9da')).toBe(true)
    expect(() => resolveNet({ ATTRIBUTION_CODE: 'Bad Code' })).toThrow()
  })
  it('rejects unknown networks', () => {
    expect(() => resolveNet({ CAPGATE_NETWORK: 'alfajores' })).toThrow()
  })
})

describe('policy values', () => {
  it('prices a receipt below the daily cap', () => {
    expect(RECEIPT_PRICE).toBe(1000n)
    expect(POLICY.dailyCap / RECEIPT_PRICE).toBe(20n)
  })
  it('uses 6-decimal stablecoins and the right registries', () => {
    expect(NETS.testnet.payToken.decimals).toBe(6)
    expect(NETS.mainnet.payToken.address).toBe('0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e')
    expect(NETS.mainnet.identityRegistry).toBe('0x8004A169FB4a3325136EB29fA0ceB6D2e539a432')
    expect(NETS.testnet.identityRegistry).toBe('0x8004A818BFB912233c491871b3d84c89A494BD9e')
  })
})
