import { describe, expect, it } from 'vitest'
import { hasPermission } from '../../server/auth/permissions'
import { constantTimeEqual, isTestMode, randomToken, sha256Hex } from '../../server/auth/tokens'
import { loginSchema, registerSchema, resetPasswordSchema, verifyEmailSchema } from '../../server/validators/auth'

describe('random tokens and hashes', () => {
  it('generates 256-bit hexadecimal tokens', () => expect(randomToken()).toMatch(/^[a-f0-9]{64}$/))
  it('generates unique tokens', () => expect(randomToken()).not.toBe(randomToken()))
  it('hashes tokens deterministically without storing the raw token', async () => {
    const token = randomToken()
    const hash = await sha256Hex(token)
    expect(hash).toMatch(/^[a-f0-9]{64}$/)
    expect(hash).not.toBe(token)
    expect(await sha256Hex(token)).toBe(hash)
  })
  it('compares equal strings safely', () => expect(constantTimeEqual('abc', 'abc')).toBe(true))
  it('rejects unequal strings', () => expect(constantTimeEqual('abc', 'abd')).toBe(false))
  it('rejects unequal lengths', () => expect(constantTimeEqual('abc', 'abcd')).toBe(false))
  it('never enables test tokens in production', () => {
    expect(isTestMode({ APP_ENV: 'production', AUTH_TEST_MODE: 'true' })).toBe(false)
    expect(isTestMode({ APP_ENV: 'development', AUTH_TEST_MODE: 'true' })).toBe(true)
  })
})

describe('RBAC permission matrix', () => {
  it('guest cannot create content', () => expect(hasPermission('guest', 'problem:create')).toBe(false))
  it('user can manage own sessions', () => expect(hasPermission('user', 'session:revoke-own')).toBe(true))
  it('user cannot change roles', () => expect(hasPermission('user', 'user:change-role')).toBe(false))
  it('moderator can review reports but not roles', () => {
    expect(hasPermission('moderator', 'report:review')).toBe(true)
    expect(hasPermission('moderator', 'user:change-role')).toBe(false)
  })
  it('admin can change roles', () => expect(hasPermission('admin', 'user:change-role')).toBe(true))
})

describe('authentication validation', () => {
  it('normalizes registration email', () => {
    const result = registerSchema.parse({ username: 'alice_01', email: ' Alice@Example.COM ', password: 'Password-12345' })
    expect(result.email).toBe('alice@example.com')
  })
  it('rejects invalid username', () => {
    expect(registerSchema.safeParse({ username: 'a!', email: 'a@example.com', password: 'Password-12345' }).success).toBe(false)
  })
  it('rejects short password', () => {
    expect(registerSchema.safeParse({ username: 'alice_01', email: 'a@example.com', password: 'Short1' }).success).toBe(false)
  })
  it('rejects client-supplied role and reputation', () => {
    expect(registerSchema.safeParse({
      username: 'alice_01', email: 'a@example.com', password: 'Password-12345', role: 'admin', reputation: 999,
    }).success).toBe(false)
  })
  it('accepts username or email login identifier', () => {
    expect(loginSchema.safeParse({ identifier: 'alice_01', password: 'secret' }).success).toBe(true)
    expect(loginSchema.safeParse({ identifier: 'a@example.com', password: 'secret' }).success).toBe(true)
  })
  it('requires a 256-bit verification token', () => {
    expect(verifyEmailSchema.safeParse({ token: 'short' }).success).toBe(false)
    expect(verifyEmailSchema.safeParse({ token: 'a'.repeat(64) }).success).toBe(true)
  })
  it('rejects extra reset fields', () => {
    expect(resetPasswordSchema.safeParse({ token: 'a'.repeat(64), password: 'Password-12345', role: 'admin' }).success).toBe(false)
  })
})
