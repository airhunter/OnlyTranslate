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

type Translate = (key: string, params?: Record<string, unknown>) => string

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

export function formatTranslationFailure(
  reason: TranslationFailureReason,
  config: Pick<Config, 'service' | 'customProviders'>,
  t: Translate,
): string {
  return t(`translationFailure.${reason}`, { service: serviceName(config, t) })
}
