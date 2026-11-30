import { describe, it, expect } from 'vitest'
import { validateLogin, validateRegister } from '@/utils/authValidation'
import { authErrorKey, safeRedirect, serverFieldErrors } from '@/utils/authErrors'
import { ApiError } from '@/api/client'

const validRegister = {
  email: 'solver@example.com',
  username: 'solver_01',
  password: 'Secure-Password-123',
  confirmPassword: 'Secure-Password-123',
}

describe('auth / validateLogin', () => {
  it('accepts email or username with a password', () => {
    expect(validateLogin({ identifier: 'solver@example.com', password: 'x' })).toBeNull()
    expect(validateLogin({ identifier: 'solver_01', password: 'x' })).toBeNull()
  })

  it('requires identifier and password', () => {
    expect(validateLogin({ identifier: '   ', password: 'x' })).toBe('auth.validation.identifierRequired')
    expect(validateLogin({ identifier: 'solver', password: '' })).toBe('auth.validation.passwordRequired')
  })
})

describe('auth / validateRegister', () => {
  it('accepts a valid form', () => {
    expect(validateRegister(validRegister)).toEqual({})
  })

  it('validates email format', () => {
    expect(validateRegister({ ...validRegister, email: '' }).email).toBe('auth.validation.emailRequired')
    expect(validateRegister({ ...validRegister, email: 'not-an-email' }).email).toBe('auth.validation.emailInvalid')
  })

  it('validates username against backend rules', () => {
    expect(validateRegister({ ...validRegister, username: 'ab' }).username).toBe('auth.validation.usernameInvalid')
    expect(validateRegister({ ...validRegister, username: 'bad name' }).username).toBe('auth.validation.usernameInvalid')
    expect(validateRegister({ ...validRegister, username: 'a'.repeat(33) }).username).toBe('auth.validation.usernameInvalid')
  })

  it('validates password length and strength', () => {
    expect(validateRegister({ ...validRegister, password: 'Short1', confirmPassword: 'Short1' }).password)
      .toBe('auth.validation.passwordTooShort')
    expect(validateRegister({ ...validRegister, password: 'onlyletterslong', confirmPassword: 'onlyletterslong' }).password)
      .toBe('auth.validation.passwordWeak')
    expect(validateRegister({ ...validRegister, password: `a1${'x'.repeat(127)}`, confirmPassword: `a1${'x'.repeat(127)}` }).password)
      .toBe('auth.validation.passwordTooLong')
  })

  it('requires matching confirmation', () => {
    expect(validateRegister({ ...validRegister, confirmPassword: '' }).confirmPassword)
      .toBe('auth.validation.confirmRequired')
    expect(validateRegister({ ...validRegister, confirmPassword: 'Different-Password-123' }).confirmPassword)
      .toBe('auth.validation.passwordMismatch')
  })
})

describe('auth / safeRedirect', () => {
  it('accepts internal paths only', () => {
    expect(safeRedirect('/ask')).toBe('/ask')
    expect(safeRedirect('/my/problems?x=1')).toBe('/my/problems?x=1')
  })

  it('rejects external and malformed targets', () => {
    expect(safeRedirect('https://evil.example')).toBeNull()
    expect(safeRedirect('//evil.example')).toBeNull()
    expect(safeRedirect('javascript:alert(1)')).toBeNull()
    expect(safeRedirect(undefined)).toBeNull()
    expect(safeRedirect(['/ask'])).toBeNull()
  })
})

describe('auth / error mapping', () => {
  it('maps server error codes to i18n keys', () => {
    expect(authErrorKey(new ApiError(401, 'INVALID_CREDENTIALS', ''))).toBe('auth.errors.invalidCredentials')
    expect(authErrorKey(new ApiError(409, 'ACCOUNT_EXISTS', ''))).toBe('auth.errors.accountExists')
    expect(authErrorKey(new ApiError(429, 'RATE_LIMITED', ''))).toBe('auth.errors.rateLimited')
    expect(authErrorKey(new ApiError(403, 'TURNSTILE_FAILED', ''))).toBe('auth.errors.antiBot')
    expect(authErrorKey(new ApiError(400, 'VALIDATION_ERROR', ''))).toBe('auth.errors.validation')
    expect(authErrorKey(new ApiError(500, 'UNKNOWN_ERROR', ''))).toBe('auth.errors.generic')
    expect(authErrorKey(new Error('offline'))).toBe('auth.errors.network')
  })

  it('maps validation details to form fields', () => {
    const error = new ApiError(400, 'VALIDATION_ERROR', 'invalid', [
      { path: ['username'], message: 'bad' },
      { path: ['email'], message: 'bad' },
      { path: ['unknown'], message: 'ignored' },
    ])
    expect(serverFieldErrors(error)).toEqual({
      username: 'auth.validation.usernameInvalid',
      email: 'auth.validation.emailInvalid',
    })
  })
})
