import { describe, it, expect } from 'vitest'
import { messages, SUPPORTED_LOCALES } from '@/i18n'

type Dict = { [key: string]: string | Dict }

function keysOf(dict: Dict, prefix = ''): string[] {
  return Object.entries(dict).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return typeof value === 'string' ? [path] : keysOf(value, path)
  })
}

describe('i18n / problem system copy', () => {
  const base = keysOf((messages['zh-CN'] as { problems: Dict }).problems).sort()

  it('ships the problem namespace in every locale', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const dict = (messages[locale] as { problems?: Dict }).problems
      expect(dict, `${locale} missing problems`).toBeTruthy()
      expect(keysOf(dict!).sort()).toEqual(base)
    }
  })

  it('ships the myProblems navigation entry in every locale', () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect((messages[locale] as { nav: Record<string, string> }).nav.myProblems).toBeTruthy()
    }
  })

  it('does not leave placeholder English copy in Chinese', () => {
    expect((messages['zh-CN'] as { problems: Record<string, string> }).problems.listTitle).toBe('问题广场')
  })
})
