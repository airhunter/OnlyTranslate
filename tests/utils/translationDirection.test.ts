import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockConfig = vi.hoisted(() => ({
  to: 'zh-Hans',
  bidirectionalTranslation: false,
  bidirectionalTarget: 'en',
  translateChineseVariants: false
}))

vi.mock('@/entrypoints/utils/config', () => ({
  config: mockConfig
}))

vi.mock('@/entrypoints/utils/common', () => ({
  detectlang: vi.fn()
}))

import { detectlang } from '@/entrypoints/utils/common'
import { resolveTranslationDirection } from '../../entrypoints/utils/translationDirection'

describe('resolveTranslationDirection', () => {
  it.each([
    ['zh-Hant', 'zh-Hans'],
    ['zh-Hans', 'zh-Hant'],
    ['zh-Hant', 'zh-Hant'],
  ])('treats %s text as the same language as a %s target by default', (source, target) => {
    mockConfig.to = target
    vi.mocked(detectlang).mockReturnValue(source)

    expect(resolveTranslationDirection('中文')).toEqual({ sourceLang: source, targetLang: target, shouldTranslate: false })
  })

  it('translates between Simplified and Traditional Chinese when variant translation is enabled', () => {
    mockConfig.translateChineseVariants = true
    vi.mocked(detectlang).mockReturnValue('zh-Hant')

    expect(resolveTranslationDirection('繁體中文')).toEqual({ sourceLang: 'zh-Hant', targetLang: 'zh-Hans', shouldTranslate: true })
  })

  it('sends Traditional Chinese to the bidirectional target only while variants are the same language', () => {
    mockConfig.bidirectionalTranslation = true
    vi.mocked(detectlang).mockReturnValue('zh-Hant')

    expect(resolveTranslationDirection('繁體中文').targetLang).toBe('en')
    mockConfig.translateChineseVariants = true
    expect(resolveTranslationDirection('繁體中文')).toEqual({ sourceLang: 'zh-Hant', targetLang: 'zh-Hans', shouldTranslate: true })
  })

  beforeEach(() => {
    mockConfig.to = 'zh-Hans'
    mockConfig.bidirectionalTranslation = false
    mockConfig.bidirectionalTarget = 'en'
    mockConfig.translateChineseVariants = false
    vi.clearAllMocks()
  })

  it('uses the default target when bidirectional translation is disabled', () => {
    vi.mocked(detectlang).mockReturnValue('en')

    expect(resolveTranslationDirection('hello')).toEqual({
      sourceLang: 'en',
      targetLang: 'zh-Hans',
      shouldTranslate: true
    })
  })

  it('preserves word boundaries when normalizing text for language detection', () => {
    vi.mocked(detectlang).mockReturnValue('en')

    resolveTranslationDirection("  I'M\nBEGINNING\u3000TO  BELIEVE  ")

    expect(detectlang).toHaveBeenCalledWith("I'M BEGINNING TO BELIEVE")
  })

  it('skips translation when source matches default target in fixed target mode', () => {
    vi.mocked(detectlang).mockReturnValue('zh-Hans')

    expect(resolveTranslationDirection('你好')).toEqual({
      sourceLang: 'zh-Hans',
      targetLang: 'zh-Hans',
      shouldTranslate: false
    })
  })

  it('translates default target language to bidirectional target when enabled', () => {
    mockConfig.bidirectionalTranslation = true
    vi.mocked(detectlang).mockReturnValue('zh-Hans')

    expect(resolveTranslationDirection('你好')).toEqual({
      sourceLang: 'zh-Hans',
      targetLang: 'en',
      shouldTranslate: true
    })
  })

  it('falls back to default target for languages outside the bidirectional pair', () => {
    mockConfig.bidirectionalTranslation = true
    vi.mocked(detectlang).mockReturnValue('fr')

    expect(resolveTranslationDirection('bonjour')).toEqual({
      sourceLang: 'fr',
      targetLang: 'zh-Hans',
      shouldTranslate: true
    })
  })

  it('treats matching default and bidirectional targets like fixed target mode', () => {
    mockConfig.bidirectionalTranslation = true
    mockConfig.bidirectionalTarget = 'zh-Hans'
    vi.mocked(detectlang).mockReturnValue('zh-Hans')

    expect(resolveTranslationDirection('你好')).toEqual({
      sourceLang: 'zh-Hans',
      targetLang: 'zh-Hans',
      shouldTranslate: false
    })
  })

  it.each(['es', 'de', 'pt', 'it'])('switches %s content to the other bidirectional language', language => {
    mockConfig.to = language
    mockConfig.bidirectionalTranslation = true
    vi.mocked(detectlang).mockReturnValue(language)

    expect(resolveTranslationDirection('source text')).toEqual({
      sourceLang: language,
      targetLang: 'en',
      shouldTranslate: true
    })
  })

  it('treats Simplified Chinese as the Traditional target language unless variant translation is enabled', () => {
    mockConfig.to = 'zh-Hant'
    mockConfig.bidirectionalTranslation = true
    vi.mocked(detectlang).mockReturnValue('zh-Hans')

    expect(resolveTranslationDirection('简体中文')).toEqual({
      sourceLang: 'zh-Hans',
      targetLang: 'en',
      shouldTranslate: true
    })

    mockConfig.translateChineseVariants = true
    expect(resolveTranslationDirection('简体中文')).toEqual({
      sourceLang: 'zh-Hans',
      targetLang: 'zh-Hant',
      shouldTranslate: true
    })
  })
})
