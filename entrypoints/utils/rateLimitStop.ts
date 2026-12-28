let stopped: { service: string, error: unknown } | null = null

/** 整页类翻译重试后仍被限流时调用：同一服务的其余段落不再发送请求，等用户决定继续或换服务。 */
export function stopForRateLimit(service: string, error: unknown): void {
  stopped = { service, error }
}

/** 该服务已因限流停下时，返回当时的错误。 */
export function getRateLimitStopError(service: string): unknown {
  return stopped?.service === service ? stopped.error : undefined
}

export function clearRateLimitStop(): void {
  stopped = null
}
