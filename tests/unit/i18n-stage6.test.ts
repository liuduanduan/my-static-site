import { describe, it, expect } from 'vitest'
import { messages, SUPPORTED_LOCALES } from '@/i18n'

type Dict = { [key: string]: string | Dict }

function keysOf(dict: Dict, prefix = ''): string[] {
  return Object.entries(dict).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return typeof value === 'string' ? [path] : keysOf(value, path)
  })
}

function valueAt(dict: Dict, key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => {
    if (!node || typeof node !== 'object') return undefined
    return (node as Dict)[part]
  }, dict)
}

const stageNamespaces = [
  'profile', 'settings', 'notifications', 'contributions', 'reports',
  'bookmarks', 'admin', 'ai', 'upload', 'turnstile', 'errors', 'notFound',
] as const

const requiredKeys = [
  'nav.notifications', 'nav.contributors', 'nav.admin', 'nav.bookmarks',
  'auth.forgotTitle', 'auth.resetTitle', 'auth.verifyTitle', 'auth.backToLogin',
  'problems.commentsTitle', 'problems.report', 'problems.bookmark',
  'solutions.bookmark', 'solutions.report', 'solutions.untitled',
  'settings.tabs.profile', 'settings.tabs.danger',
  'contributions.levels.newcomer', 'contributions.badges.first_problem',
  'notifications.types.solution_accepted', 'reports.reasons.spam',
  'admin.tabs.overview', 'ai.assist.risks', 'turnstile.loadFailed',
] as const

describe('i18n / stages 6-10 copy', () => {
  it('ships identical key sets for every new namespace', () => {
    for (const namespace of stageNamespaces) {
      const base = keysOf((messages['zh-CN'] as Record<string, Dict>)[namespace]).sort()
      expect(base.length, `${namespace} should not be empty`).toBeGreaterThan(0)
      for (const locale of SUPPORTED_LOCALES) {
        const dict = (messages[locale] as Record<string, Dict | undefined>)[namespace]
        expect(dict, `${locale} missing ${namespace}`).toBeTruthy()
        expect(keysOf(dict!).sort(), `${locale}.${namespace}`).toEqual(base)
      }
    }
  })

  it('contains every required cross-cutting key', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const dict = messages[locale] as Dict
      for (const key of requiredKeys) {
        const value = valueAt(dict, key)
        expect(typeof value, `${locale}.${key}`).toBe('string')
        expect((value as string).trim().length, `${locale}.${key}`).toBeGreaterThan(0)
      }
    }
  })

  it('translates the new copy instead of copying English or Chinese', () => {
    for (const locale of ['ja', 'ko', 'vi', 'es'] as const) {
      const dict = messages[locale] as Dict
      const en = valueAt(messages.en as Dict, 'settings.title')
      expect(valueAt(dict, 'settings.title')).not.toBe(en)
      expect(valueAt(dict, 'notFound.title')).not.toBe(valueAt(messages.en as Dict, 'notFound.title'))
    }
  })

  it('keeps placeholder tokens consistent across locales', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const dict = messages[locale] as Dict
      expect(valueAt(dict, 'problems.replyingTo')).toContain('{name}')
      expect(valueAt(dict, 'admin.users.confirmRole')).toContain('{role}')
    }
  })
})
