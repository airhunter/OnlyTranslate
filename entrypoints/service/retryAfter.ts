/** 服务返回建议等待时间时，附在错误信息里带回页面；消息通道只能传递文字，拿不到响应头。 */
export function retryAfterDetail(resp: Response): string {
    const value = resp.headers?.get?.('Retry-After')?.trim()
    if (!value) return ''
    const seconds = /^\d+$/.test(value)
        ? Number(value)
        : Math.ceil((Date.parse(value) - Date.now()) / 1000)
    return seconds > 0 ? ` Retry-After: ${seconds}` : ''
}
