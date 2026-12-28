import { isContentSafetyError } from './contentSafetyError'
import type { Config } from './model'
import { options, services } from './option'
import { classifyTranslationDiagnosticError } from './translationDiagnostics'

export type TranslationFailureReason =
  | 'contentFilter'
  | 'rateLimit'
  | 'quota'
  | 'authentication'
  | 'timeout'
  | 'network'
  | 'unavailable'
  | 'invalidResponse'
  | 'unknown'

type Translate = (key: string, params?: Record<string, string | number>) => string

/** 把翻译错误归为用户能看懂、能处理的原因；错误原文可能包含服务端返回的内容，不直接展示。 */
export function resolveTranslationFailureReason(error: unknown): TranslationFailureReason {
  const message = error instanceof Error ? error.message : String(error ?? '')
  if (isContentSafetyError(message)) return 'contentFilter'
  if (/\b402\b|insufficient[_ ](?:quota|balance)|余额不足/i.test(message)) return 'quota'
  // Gemini 的密钥错误返回 400，只能从内容判断。
  if (/api[_ ]key[_ ](?:not valid|invalid)|invalid[_ ]api[_ ]key/i.test(message)) return 'authentication'
  if (/逾時|タイムアウト/.test(message)) return 'timeout'
  if (/returned the source text|removed inline math marker|未返回内容|未返回內容|no content|内容が返されません/.test(message)) return 'invalidResponse'

  const type = classifyTranslationDiagnosticError(error)
  if (type === 'rate_limit') return 'rateLimit'
  if (type === 'authentication' || type === 'timeout' || type === 'network') return type
  if (type === 'provider_5xx' || type === 'microsoft_endpoint_unavailable' || type === 'http_404') return 'unavailable'
  if (type === 'response_parse') return 'invalidResponse'
  return 'unknown'
}

/** 服务端建议的等待秒数；没有给出时返回 undefined。 */
export function resolveRetryAfterSeconds(error: unknown): number | undefined {
  const message = error instanceof Error ? error.message : String(error ?? '')
  // Gemini 不返回 Retry-After 响应头，而是在正文里给出 retryDelay。
  const match = /Retry-After: (\d+)/.exec(message) ?? /"retryDelay"\s*:\s*"(\d+)/.exec(message)
  const seconds = Number(match?.[1])
  return seconds > 0 ? seconds : undefined
}

// 默认三次重试共等待约 7 秒；服务要求等更久时，重试只会白白多发请求。
const MAX_RATE_LIMIT_RETRY_WAIT_SECONDS = 7

export function isRateLimitError(error: unknown): boolean {
  return resolveTranslationFailureReason(error) === 'rateLimit'
}

export function shouldSkipRateLimitRetry(error: unknown): boolean {
  return isRateLimitError(error) && (resolveRetryAfterSeconds(error) ?? 0) > MAX_RATE_LIMIT_RETRY_WAIT_SECONDS
}

/** 同一页的失败原因可能不同，取出现最多的一个。 */
export function mostCommonFailureReason(
  reasons: readonly TranslationFailureReason[],
): TranslationFailureReason | undefined {
  const counts = new Map<TranslationFailureReason, number>()
  reasons.forEach(reason => counts.set(reason, (counts.get(reason) ?? 0) + 1))
  return [...counts].sort((left, right) => right[1] - left[1])[0]?.[0]
}

function serviceName(config: Pick<Config, 'service' | 'customProviders'>, t: Translate): string {
  const { service } = config
  if (service === services.google) return t('translationFailure.google')
  if (service === services.microsoft) return t('translationFailure.microsoft')
  if (service === services.chromeTranslator) return t('translationFailure.chrome')
  return config.customProviders?.find(provider => provider.id === service)?.name
    || options.services.find(item => item.value === service)?.label
    || service
}

/** 服务没有给出等待时间时，按 1 分钟估计。 */
function formatWait(seconds: number | undefined, t: Translate): string {
  const wait = seconds ?? 60
  return wait < 60
    ? t('translationFailure.waitSeconds', { count: wait })
    : t('translationFailure.waitMinutes', { count: Math.ceil(wait / 60) })
}

export function formatTranslationFailure(
  reason: TranslationFailureReason,
  config: Pick<Config, 'service' | 'customProviders'>,
  t: Translate,
  /** paused：整页或字幕翻译已停下，等用户决定是否继续。 */
  rateLimit: { retryAfterSeconds?: number, paused?: boolean | 'subtitle' } = {},
): string {
  const service = serviceName(config, t)
  if (reason === 'rateLimit') {
    const key = rateLimit.paused === 'subtitle'
      ? 'rateLimitSubtitlePaused'
      : rateLimit.paused ? 'rateLimitPaused' : 'rateLimit'
    return t(`translationFailure.${key}`, {
      service,
      wait: formatWait(rateLimit.retryAfterSeconds, t),
    })
  }
  return t(`translationFailure.${reason}`, { service })
}
