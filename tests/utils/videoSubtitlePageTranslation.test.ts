import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/entrypoints/utils/config', () => ({
  config: {
    translationScope: 'smart',
    display: 1
  }
}))

vi.mock('@/entrypoints/utils/translateApi', () => ({
  cancelAllTranslations: vi.fn(),
  translateText: vi.fn()
}))

vi.mock('@/entrypoints/utils/icon', () => ({
  insertFailedTip: vi.fn(),
  insertLoadingSpinner: vi.fn(() => ({ remove: vi.fn() }))
}))

vi.mock('element-plus', () => ({
  ElMessage: {
    error: vi.fn(),
    success: vi.fn()
  }
}))

import { resolveAutoTranslationTarget } from '@/entrypoints/main/translationTarget/collect'
import { SubtitleOverlay } from '@/entrypoints/video/overlay'

describe('video subtitle overlay and page translation', () => {
  beforeEach(() => {
    document.body.replaceChildren()
    document.documentElement.removeAttribute('translate')
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1))
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
  })

  it.each([
    ['smart', false],
    ['full', false],
    // 手动翻译 <html translate="no"> 页面时只豁免根节点，字幕层自身的 translate="no" 仍然生效。
    ['smart', true],
    ['full', true],
  ] as const)('keeps rendered subtitles out of %s page translation (page opt-out override: %s)', (scope, pageOptOut) => {
    document.body.innerHTML = `<div class="timeline-item">
      <div id="post" class="tweet-content">I finally tried the new trail this weekend and the view at the top was worth every step.</div>
      <div id="player" class="attachment video-container"><video></video></div>
    </div>`
    const video = document.querySelector('video')!
    video.currentTime = 1
    const overlay = new SubtitleOverlay()
    overlay.mount(video, document.getElementById('player')!)
    overlay.setSegments([{
      id: 'segment',
      start: 0,
      end: 10,
      sourceText: 'We finally reached the top, and the view up here is absolutely beautiful.',
      translatedText: '我们终于到达了山顶，这里的风景非常美丽。',
      status: 'translated'
    }])
    const container = document.getElementById('fr-subtitle-overlay')!
    expect(container.textContent).toContain('We finally reached the top')

    if (pageOptOut) document.documentElement.setAttribute('translate', 'no')
    const nodes = resolveAutoTranslationTarget(scope, pageOptOut ? { allowedPageTranslateRoot: document.documentElement } : {}).nodes
    expect(nodes).toContain(document.getElementById('post'))
    expect(nodes.filter(node => container.contains(node) || node.contains(container))).toEqual([])
    overlay.cleanup()
  })
})
