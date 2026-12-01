import { describe, expect, it } from 'vitest'
import {
  hashPassword,
  verifyPassword,
  passwordNeedsRehash,
  passwordPepper,
  PasswordConfigError,
  PASSWORD_PARAMETERS,
} from '../../server/auth/password'

const LEGACY_V1_100K = '$pbkdf2-sha256$i=100000$00112233445566778899aabbccddeeff$4518016009354f2c5efbedaf9125b980d7967638b204672883aa597effa36e75'
const LEGACY_V1_600K = '$pbkdf2-sha256$i=600000$00112233445566778899aabbccddeeff$07eb6e9f969c8ffecb088454f2356eb6c5fbe3773ff5c55517e10e5d01443d3a'

describe('PBKDF2 password storage', () => {
  it('stores a versioned PBKDF2-SHA256 hash, never plaintext', async () => {
    const hash = await hashPassword('Correct-Horse-123')
    expect(hash.startsWith('$pbkdf2-sha256-v2$')).toBe(true)
    expect(hash).toContain(`i=${PASSWORD_PARAMETERS.iterations}`)
    expect(hash).not.toContain('Correct-Horse-123')
  })

  it('keeps the iteration count within the Workers platform limit', () => {
    expect(PASSWORD_PARAMETERS.iterations).toBeLessThanOrEqual(100_000)
  })

  it('verifies the correct password', async () => {
    const hash = await hashPassword('Correct-Horse-123')
    expect(await verifyPassword('Correct-Horse-123', hash)).toBe(true)
  })

  it('rejects an incorrect password', async () => {
    const hash = await hashPassword('Correct-Horse-123')
    expect(await verifyPassword('Wrong-Horse-123', hash)).toBe(false)
  })

  it('uses a fresh random salt for every hash', async () => {
    const first = await hashPassword('Correct-Horse-123')
    const second = await hashPassword('Correct-Horse-123')
    expect(first).not.toBe(second)
    expect(first.split('$')[3]).not.toBe(second.split('$')[3])
  })

  it('requires the same pepper when configured', async () => {
    const hash = await hashPassword('Correct-Horse-123', 'server-pepper')
    expect(await verifyPassword('Correct-Horse-123', hash, 'server-pepper')).toBe(true)
    expect(await verifyPassword('Correct-Horse-123', hash, 'wrong-pepper')).toBe(false)
    expect(await verifyPassword('Correct-Horse-123', hash)).toBe(false)
  })

  it('still verifies legacy v1 hashes and flags them for rehash', async () => {
    expect(await verifyPassword('Legacy-Password-123', LEGACY_V1_100K)).toBe(true)
    expect(await verifyPassword('Legacy-Password-123', LEGACY_V1_600K)).toBe(true)
    expect(await verifyPassword('Wrong-Password-123', LEGACY_V1_100K)).toBe(false)
    expect(passwordNeedsRehash(LEGACY_V1_100K)).toBe(true)
    expect(passwordNeedsRehash(LEGACY_V1_600K)).toBe(true)
    expect(passwordNeedsRehash(await hashPassword('Correct-Horse-123'))).toBe(false)
  })

  it('does not silently accept legacy or malformed hashes', async () => {
    expect(await verifyPassword('password-123', 'scrypt:16384:8:1$abc$def')).toBe(false)
    expect(await verifyPassword('password-123', 'plaintext')).toBe(false)
    expect(await verifyPassword('password-123', '$pbkdf2-sha256-v2$i=100000$bad$hash')).toBe(false)
  })

  it('fails fast in production when the pepper is missing', () => {
    expect(() => passwordPepper({ APP_ENV: 'production' })).toThrow(PasswordConfigError)
    expect(() => passwordPepper({ APP_ENV: 'production', PASSWORD_PEPPER: 'p' })).not.toThrow()
    expect(passwordPepper({ APP_ENV: 'development' })).toBeUndefined()
    expect(passwordPepper({ APP_ENV: 'development', PASSWORD_PEPPER: 'p' })).toBe('p')
  })
})
