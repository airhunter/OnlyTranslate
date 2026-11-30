import { describe, expect, it } from 'vitest'

import { detectChineseScript, detectlang } from '@/entrypoints/utils/common'

describe('Chinese script detection', () => {
  it('distinguishes Traditional and Simplified Chinese detected by franc', () => {
    expect(detectlang('這個網頁是用繁體中文寫的，我們希望讀者可以看到正確的翻譯結果。')).toBe('zh-Hant')
    expect(detectlang('这个网页是用简体中文写的，我们希望读者可以看到正确的翻译结果。')).toBe('zh-Hans')
  })

  it('uses the majority script when a passage quotes the other script', () => {
    expect(detectChineseScript('这篇文章介绍了台湾作家「張愛玲」的作品，以及她对现代文学的影响。')).toBe('zh-Hans')
    expect(detectChineseScript('這篇文章介紹了大陸作家「鲁迅」的作品，以及他對現代文學的影響。')).toBe('zh-Hant')
  })

  it('keeps the existing Simplified default when no script-specific character appears', () => {
    expect(detectChineseScript('中文的日子')).toBe('zh-Hans')
  })
})
