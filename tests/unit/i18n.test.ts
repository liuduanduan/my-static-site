import { describe, it, expect } from 'vitest'
import { normalizeLocale, SUPPORTED_LOCALES, DEFAULT_LOCALE } from '@/i18n'

describe('i18n / normalizeLocale', () => {
  it('accepts exact matches', () => {
    expect(normalizeLocale('zh-CN')).toBe('zh-CN')
    expect(normalizeLocale('en')).toBe('en')
    expect(normalizeLocale('ja')).toBe('ja')
  })

  it('normalizes case', () => {
    expect(normalizeLocale('ZH-CN')).toBe('zh-CN')
    expect(normalizeLocale('EN')).toBe('en')
  })

  it('falls back to primary language for variants', () => {
    expect(normalizeLocale('en-US')).toBe('en')
    expect(normalizeLocale('en-GB')).toBe('en')
    expect(normalizeLocale('zh-Hans')).toBe('zh-CN')
    expect(normalizeLocale('ja-JP')).toBe('ja')
    expect(normalizeLocale('ko-KR')).toBe('ko')
  })

  it('returns null for unsupported', () => {
    expect(normalizeLocale('fr-FR')).toBeNull()
    expect(normalizeLocale('de')).toBeNull()
    expect(normalizeLocale('ru')).toBeNull()
  })

  it('returns null for empty/garbage', () => {
    expect(normalizeLocale('')).toBeNull()
    expect(normalizeLocale(null)).toBeNull()
    expect(normalizeLocale(undefined)).toBeNull()
  })

  it('all supported locales are valid', () => {
    expect(SUPPORTED_LOCALES).toContain('zh-CN')
    expect(SUPPORTED_LOCALES).toContain('en')
    expect(DEFAULT_LOCALE).toBe('zh-CN')
    expect(SUPPORTED_LOCALES.length).toBe(6)
  })
})
