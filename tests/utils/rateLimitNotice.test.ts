import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/entrypoints/utils/config', () => ({ config: { service: 'google', customProviders: [] } }))

import {
  hideRateLimitNotice,
  RATE_LIMIT_NOTICE_ID,
  showRateLimitNotice,
  SUBTITLE_RATE_LIMIT_NOTICE_ID,
} from '@/entrypoints/main/rateLimitNotice'
import { setLocale } from '@/entrypoints/utils/i18n/locale'

describe('rate limit notice', () => {
  afterEach(() => {
    hideRateLimitNotice()
    hideRateLimitNotice('subtitle')
    Reflect.deleteProperty(document, 'fullscreenElement')
  })

  it('keeps page and subtitle notices independent', () => {
    setLocale('zh-CN')
    showRateLimitNotice({}, vi.fn())
    showRateLimitNotice({ scope: 'subtitle', retryAfterSeconds: 30 }, vi.fn())
    expect(document.getElementById(SUBTITLE_RATE_LIMIT_NOTICE_ID)!.shadowRoot!.querySelector('.message')!.textContent)
      .toBe('Google 翻译：厂商服务限流，已暂停字幕翻译，当前显示原文。建议等待约 30 秒后再继续，或更换翻译服务。')

    hideRateLimitNotice('subtitle')
    expect(document.getElementById(SUBTITLE_RATE_LIMIT_NOTICE_ID)).toBeNull()
    expect(document.getElementById(RATE_LIMIT_NOTICE_ID)).not.toBeNull()
  })

  it('stays visible when the player enters and leaves fullscreen', () => {
    const player = document.createElement('div')
    document.body.append(player)
    let fullscreen: Element | null = null
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fullscreen })
    showRateLimitNotice({ scope: 'subtitle' }, vi.fn())
    const notice = document.getElementById(SUBTITLE_RATE_LIMIT_NOTICE_ID)!

    fullscreen = player
    document.dispatchEvent(new Event('fullscreenchange'))
    expect(notice.parentElement).toBe(player)
    fullscreen = null
    document.dispatchEvent(new Event('fullscreenchange'))
    expect(notice.parentElement).toBe(document.documentElement)
  })
})
