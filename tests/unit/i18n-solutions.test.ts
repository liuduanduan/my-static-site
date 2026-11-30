import { describe, it, expect } from 'vitest'
import { messages, SUPPORTED_LOCALES } from '@/i18n'

type Dict = { [key: string]: string | Dict }

function keysOf(dict: Dict, prefix = ''): string[] {
  return Object.entries(dict).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return typeof value === 'string' ? [path] : keysOf(value, path)
  })
}

describe('i18n / solution system copy', () => {
  const base = keysOf((messages['zh-CN'] as { solutions: Dict }).solutions).sort()

  it('ships the solutions namespace in every locale', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const dict = (messages[locale] as { solutions?: Dict }).solutions
      expect(dict, `${locale} missing solutions`).toBeTruthy()
      expect(keysOf(dict!).sort()).toEqual(base)
    }
  })

  it('covers verification platform states in every locale', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const platform = (messages[locale] as {
        solutions: { platformStatus: Record<string, string> }
      }).solutions.platformStatus
      for (const key of ['submitted', 'confirmed', 'rejected']) {
        expect(platform[key], `${locale}.${key}`).toBeTruthy()
      }
    }
  })

  it('does not leave placeholder English copy in Chinese', () => {
    expect((messages['zh-CN'] as { solutions: Record<string, string> }).solutions.sectionTitle).toBe('解决方案')
  })
})
