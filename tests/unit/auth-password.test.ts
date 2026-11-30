import { describe, expect, it } from 'vitest'
import { hashPassword, verifyPassword, PASSWORD_PARAMETERS } from '../../server/auth/password'

describe('PBKDF2 password storage', () => {
  it('stores an encoded PBKDF2-SHA256 hash, never plaintext', async () => {
    const hash = await hashPassword('Correct-Horse-123')
    expect(hash.startsWith('$pbkdf2-sha256$')).toBe(true)
    expect(hash).not.toContain('Correct-Horse-123')
    expect(hash).toContain(`i=${PASSWORD_PARAMETERS.iterations}`)
  })

  it('verifies the correct password', async () => {
    const hash = await hashPassword('Correct-Horse-123')
    expect(await verifyPassword('Correct-Horse-123', hash)).toBe(true)
  })

  it('rejects an incorrect password', async () => {
    const hash = await hashPassword('Correct-Horse-123')
    expect(await verifyPassword('Wrong-Horse-123', hash)).toBe(false)
  })

  it('uses a fresh salt for every hash', async () => {
    const first = await hashPassword('Correct-Horse-123')
    const second = await hashPassword('Correct-Horse-123')
    expect(first).not.toBe(second)
  })

  it('requires the same pepper when configured', async () => {
    const hash = await hashPassword('Correct-Horse-123', 'server-pepper')
    expect(await verifyPassword('Correct-Horse-123', hash, 'server-pepper')).toBe(true)
    expect(await verifyPassword('Correct-Horse-123', hash, 'wrong-pepper')).toBe(false)
  })

  it('does not silently accept legacy or malformed hashes', async () => {
    expect(await verifyPassword('password-123', 'scrypt:16384:8:1$abc$def')).toBe(false)
    expect(await verifyPassword('password-123', 'plaintext')).toBe(false)
  })
})
