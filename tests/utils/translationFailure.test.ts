import { describe, expect, it } from 'vitest'
import {
  formatTranslationFailure,
  mostCommonFailureReason,
  resolveTranslationFailureReason,
} from '../../entrypoints/utils/translationFailure'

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
