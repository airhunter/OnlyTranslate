import { beforeEach, describe, expect, it, vi } from 'vitest'

const tip = vi.hoisted(() => ({ sendErrorMessage: vi.fn(), sendWarningMessage: vi.fn() }))
vi.mock('@/entrypoints/utils/tip', () => tip)
vi.mock('element-plus/es/components/message/style/css', () => ({}))
vi.mock('@/entrypoints/main/trans', () => ({
  handleBilingualTranslation: vi.fn(),
  handleSingleTranslation: vi.fn(),
}))
vi.mock('@/entrypoints/utils/config', () => ({ config: { service: 'custom_1', display: 1 } }))

import { insertFailedTip } from '@/entrypoints/utils/icon'
import { setLocale } from '@/entrypoints/utils/i18n/locale'

function clickReason(message: string) {
  const node = document.createElement('p')
  insertFailedTip(node, message, document.createElement('span'))
  node.querySelector<HTMLElement>('.only-translate-reason')!.click()
}

describe('webpage translation failure tip', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setLocale('zh-CN')
  })

  it('explains a provider content safety rejection without showing the raw response', () => {
    clickReason('Error: 翻译失败: 400  body: {"error":{"code":"data_inspection_failed","message":"Output data may contain inappropriate content."},"model":"qwen"}')
    expect(tip.sendErrorMessage).not.toHaveBeenCalled()
    const message = tip.sendWarningMessage.mock.calls[0]![0]
    expect(message).toContain('这不是扩展故障')
    expect(message).not.toContain('data_inspection_failed')
  })

  it('summarizes a rate limit instead of showing the raw page', () => {
    clickReason('Error: 翻译失败: 429  body: <!DOCTYPE html>')
    expect(tip.sendWarningMessage.mock.calls[0]![0]).toContain('厂商服务限流，暂时无法翻译')
  })

  it('keeps other errors unchanged', () => {
    clickReason('Error: something else')
    expect(tip.sendErrorMessage).toHaveBeenCalledWith('Error: something else')
  })
})
