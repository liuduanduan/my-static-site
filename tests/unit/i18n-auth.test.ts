import { describe, it, expect } from 'vitest'
import { messages, SUPPORTED_LOCALES } from '@/i18n'

type Dict = { [key: string]: string | Dict }

function keysOf(dict: Dict, prefix = ''): string[] {
  return Object.entries(dict).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return typeof value === 'string' ? [path] : keysOf(value, path)
  })
}

describe('i18n / auth copy', () => {
  const base = keysOf((messages['zh-CN'] as { auth: Dict }).auth).sort()

  it('ships the auth namespace in every locale', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const dict = (messages[locale] as { auth?: Dict }).auth
      expect(dict, `${locale} missing auth`).toBeTruthy()
      expect(keysOf(dict!).sort()).toEqual(base)
    }
  })

  it('covers every form validation message', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const validation = (messages[locale] as { auth: { validation: Record<string, string> } }).auth.validation
      for (const key of [
        'identifierRequired', 'emailRequired', 'emailInvalid', 'usernameRequired', 'usernameInvalid',
        'passwordRequired', 'passwordTooShort', 'passwordTooLong', 'passwordWeak',
        'confirmRequired', 'passwordMismatch',
      ]) {
        expect(validation[key], `${locale} missing ${key}`).toBeTruthy()
      }
    }
  })

  it('localizes sign-in and sign-up headings', () => {
    expect((messages['zh-CN'] as { auth: Record<string, string> }).auth.signInTitle).toBe('欢迎回来')
    expect((messages.ja as { auth: Record<string, string> }).auth.signInTitle).toBe('おかえりなさい')
    expect((messages.es as { auth: Record<string, string> }).auth.signInTitle).toBe('Bienvenido de nuevo')
  })

  it('escapes vue-i18n special characters', () => {
    const flattened = (dict: Dict): string[] =>
      Object.values(dict).flatMap((value) => (typeof value === 'string' ? [value] : flattened(value)))
    for (const locale of SUPPORTED_LOCALES) {
      for (const value of flattened((messages[locale] as { auth: Dict }).auth)) {
        const raw = value.replace(/\{['"]@['"]\}/g, '')
        expect(raw, `${locale} contains raw @: ${value}`).not.toContain('@')
        expect(raw, `${locale} contains raw |: ${value}`).not.toContain('|')
      }
    }
  })
})
