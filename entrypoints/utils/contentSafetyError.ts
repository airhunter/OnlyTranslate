// 各家 AI 服务拒绝返回内容时使用的错误码或固定文案，只匹配明确的标识，避免把普通 400 误判为内容审核。
const CONTENT_SAFETY_PATTERNS = [
  /data_?inspection_?failed|inappropriate content/i, // 阿里云百炼（通义千问）
  /content_filter|content_policy_violation|ResponsibleAIPolicyViolation/i, // OpenAI、Azure 及兼容接口
  /content exists risk/i, // DeepSeek
  /"code"\s*:\s*"?1301\b/, // 智谱
  /SensitiveContentDetected|InputTextRiskDetection/i, // 火山方舟（豆包）
]

/** AI 服务商的内容安全审核拒绝了请求，不是扩展或配置故障。 */
export function isContentSafetyError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '')
  return CONTENT_SAFETY_PATTERNS.some(pattern => pattern.test(message))
}
