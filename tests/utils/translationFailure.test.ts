import { describe, expect, it } from 'vitest'
import {
  formatTranslationFailure,
  mostCommonFailureReason,
  resolveRetryAfterSeconds,
  resolveTranslationFailureReason,
} from '../../entrypoints/utils/translationFailure'
import { retryAfterDetail } from '../../entrypoints/service/retryAfter'
import { setLocale } from '../../entrypoints/utils/i18n/locale'
import { t } from '../../entrypoints/utils/i18n/page'

describe('translation failure reasons', () => {
  it.each([
    ['翻译失败: 429  body: <!DOCTYPE html>', 'rateLimit'],
    ['Translation failed: 429 Too Many Requests body: {"code":"insufficient_quota"}', 'quota'],
    ['翻译失败: 402 Payment Required', 'quota'],
    ['翻译失败: 401 Unauthorized', 'authentication'],
    ['翻译失败: 400 Bad Request body: API key not valid. Please pass a valid API key.', 'authentication'],
    ['翻译请求超时', 'timeout'],
    ['翻譯請求逾時', 'timeout'],
    ['翻訳リクエストがタイムアウトしました', 'timeout'],
    ['微软免配置翻译接口暂时不可用: Failed to fetch', 'network'],
    ['微软免配置翻译接口暂时不可用: HTTP 404 Not Found', 'unavailable'],
    ['翻译失败: 503 Service Unavailable', 'unavailable'],
    ['翻译失败: 上游未返回内容', 'invalidResponse'],
    ['Translation service returned the source text', 'invalidResponse'],
    ['翻译失败: 400  body: {"error":{"code":"data_inspection_failed","param":null,"message":"Output data may contain inappropriate content.","type":"data_inspection_failed"},"id":"chatcmpl-429"}', 'contentFilter'],
    ['翻译失败: 400 body: {"error":{"message":"Content Exists Risk","type":"invalid_request_error"}}', 'contentFilter'],
    ['翻译失败: 400 body: {"error":{"code":"content_filter","innererror":{"code":"ResponsibleAIPolicyViolation"}}}', 'contentFilter'],
    ['翻译失败: 400 body: {"error":{"code":"1301","message":"..."}}', 'contentFilter'],
    ['翻译失败: 400 Bad Request body: {"error":{"message":"Invalid model"}}', 'unknown'],
    ['something else', 'unknown'],
  ])('maps "%s" to %s', (message, reason) => {
    expect(resolveTranslationFailureReason(new Error(message))).toBe(reason)
  })

  it('reads the suggested wait and falls back to about a minute', () => {
    expect(resolveRetryAfterSeconds(new Error('翻译失败: 429  Retry-After: 30 body: x'))).toBe(30)
    expect(resolveRetryAfterSeconds('429 body: {"retryDelay": "34.07s"}')).toBe(34)
    expect(resolveRetryAfterSeconds('429 Too Many Requests')).toBeUndefined()

    setLocale('zh-CN')
    const config = { service: 'google', customProviders: [] }
    expect(formatTranslationFailure('rateLimit', config, t, { paused: true }))
      .toBe('Google 翻译：厂商服务限流，已暂停翻译。建议等待约 1 分钟后再继续，或更换翻译服务。')
    expect(formatTranslationFailure('rateLimit', config, t, { retryAfterSeconds: 30 })).toContain('约 30 秒')
    expect(formatTranslationFailure('rateLimit', config, t, { retryAfterSeconds: 90 })).toContain('约 2 分钟')
  })

  it('passes the Retry-After header on, as seconds or a date', () => {
    const response = (value?: string) => new Response('', { headers: value ? { 'Retry-After': value } : {} })
    expect(retryAfterDetail(response('30'))).toBe(' Retry-After: 30')
    expect(retryAfterDetail(response(new Date(Date.now() + 60_000).toUTCString()))).toMatch(/^ Retry-After: (?:59|60)$/)
    expect(retryAfterDetail(response())).toBe('')
    expect(retryAfterDetail(response('soon'))).toBe('')
  })

  it('uses the most frequent reason', () => {
    expect(mostCommonFailureReason(['timeout', 'rateLimit', 'rateLimit'])).toBe('rateLimit')
    expect(mostCommonFailureReason([])).toBeUndefined()
  })

  it('names the current service, including custom providers', () => {
    const t = (key: string, params?: Record<string, unknown>) => params ? `${key}|${params.service}` : key
    expect(formatTranslationFailure('rateLimit', { service: 'google', customProviders: [] }, t))
      .toBe('translationFailure.rateLimit|translationFailure.google')
    expect(formatTranslationFailure('quota', {
      service: 'custom_1',
      customProviders: [{ id: 'custom_1', name: 'My provider' }],
    } as never, t)).toBe('translationFailure.quota|My provider')
  })
})
