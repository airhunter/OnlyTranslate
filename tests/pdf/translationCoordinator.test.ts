import { describe, expect, it, vi } from 'vitest'

vi.mock('@/entrypoints/utils/translateApi', () => ({
  cancelAllTranslations: vi.fn(),
  isTranslationCancelledError: vi.fn(() => false),
  translateText: vi.fn(),
}))

vi.mock('@/entrypoints/utils/translationDiagnostics', () => ({
  createTranslationDiagnosticId: vi.fn(() => 'pdf-session'),
}))

vi.mock('@/entrypoints/utils/translationDirection', () => ({
  resolveTranslationDirection: vi.fn(() => ({
    sourceLang: 'en',
    targetLang: 'zh-Hans',
    shouldTranslate: true,
  })),
}))

import type { PdfTextBlock } from '@/entrypoints/pdf/layout'
import { cancelAllTranslations } from '@/entrypoints/utils/translateApi'
import { PdfTranslationCoordinator } from '@/entrypoints/pdf/translationCoordinator'

function block(id: string, text: string, translatable = true): PdfTextBlock {
  return {
    id,
    text,
    x: 0,
    y: 0,
    width: 100,
    height: 20,
    column: 'left',
    kind: translatable ? 'body' : 'formula',
    translatable,
  }
}

describe('PdfTranslationCoordinator', () => {
  it('translates readable blocks with shared high-priority batching and skips formulas', async () => {
    const translate = vi.fn(async (text: string) => `译文：${text}`)
    const onTranslation = vi.fn()
    const onStatus = vi.fn()
    const coordinator = new PdfTranslationCoordinator({ translate, onTranslation, onStatus })

    await coordinator.start([
      block('body-1', 'Readable paragraph'),
      block('formula-1', 'x = y + 1', false),
    ], 'Paper · page 1', 'https://example.com/paper.pdf')

    expect(translate).toHaveBeenCalledTimes(1)
    expect(translate).toHaveBeenCalledWith('Readable paragraph', 'Paper · page 1', expect.objectContaining({
      allowBatch: true,
      priority: 'high',
      diagnostics: expect.objectContaining({
        scene: 'pdf',
        pageUrl: 'https://example.com/paper.pdf',
      }),
    }))
    expect(onTranslation).toHaveBeenCalledWith('body-1', '译文：Readable paragraph')
    expect(onStatus).toHaveBeenLastCalledWith({ total: 1, completed: 1, failed: 0, running: false })
  })

  it('does not publish a stale translation after cancellation', async () => {
    let resolveTranslation!: (translation: string) => void
    const translate = vi.fn(() => new Promise<string>(resolve => {
      resolveTranslation = resolve
    }))
    const onTranslation = vi.fn()
    const coordinator = new PdfTranslationCoordinator({ translate, onTranslation })

    const pending = coordinator.start([block('body-1', 'Old page')], 'page 1')
    coordinator.cancel()
    resolveTranslation('旧页译文')
    await pending

    expect(onTranslation).not.toHaveBeenCalled()
  })

  it('protects academic acronyms and normalizes an ambiguous Chinese section heading', async () => {
    const translate = vi.fn(async (text: string) => {
      if (text === 'Abstract') return '抽象的'
      return text.replace('These {{PDFTERM0}} use the {{PDFTERM1}} framework.', '这些 {{PDFTERM0}} 使用 {{PDFTERM1}} 框架。')
    })
    const onTranslation = vi.fn()
    const coordinator = new PdfTranslationCoordinator({ translate, onTranslation })

    await coordinator.start([
      { ...block('heading', 'Abstract'), kind: 'heading' },
      block('body', 'These LLMs use the MAPS framework.'),
    ], 'paper · page 1')

    expect(translate).toHaveBeenCalledWith(
      'These {{PDFTERM0}} use the {{PDFTERM1}} framework.',
      'paper · page 1',
      expect.any(Object),
    )
    expect(onTranslation).toHaveBeenCalledWith('heading', '摘要')
    expect(onTranslation).toHaveBeenCalledWith('body', '这些 LLMs 使用 MAPS 框架。')
  })

  it('translates the completed cross-page source instead of the visible fragment', async () => {
    const translate = vi.fn(async () => '尽管最近大语言模型研究进展迅速。')
    const onTranslation = vi.fn()
    const coordinator = new PdfTranslationCoordinator({ translate, onTranslation })

    await coordinator.start([{
      ...block('body', 'Although recent'),
      translationSource: 'Although recent advances in LLM research are rapid.',
    }], 'paper · page 1')

    expect(translate).toHaveBeenCalledWith(
      'Although recent advances in {{PDFTERM0}} research are rapid.',
      'paper · page 1',
      expect.any(Object),
    )
    expect(onTranslation).toHaveBeenCalledWith('body', '尽管最近大语言模型研究进展迅速。')
  })

  it('protects inline math markers and restores them after translation', async () => {
    const token = '{{pdfmath:page-2:block-1:0}}'
    const translate = vi.fn(async (text: string) => text.replace(
      `The token ${'{{PDFMATH0}}'} is predicted.`,
      `预测词元 ${'{{PDFMATH0}}'}。`,
    ))
    const onTranslation = vi.fn()
    const coordinator = new PdfTranslationCoordinator({ translate, onTranslation })

    await coordinator.start([{
      ...block('body', `The token ${token} is predicted.`),
      mathSource: `The token ${token} is predicted.`,
      inlineMath: [{ token, latex: 'e_{1}^{i-1}', source: 'e_1^i-1' }],
    }], 'paper · page 2')

    expect(translate).toHaveBeenCalledWith(
      'The token {{PDFMATH0}} is predicted.',
      'paper · page 2',
      expect.any(Object),
    )
    expect(onTranslation).toHaveBeenCalledWith('body', `预测词元 ${token}。`)
  })

  it('uses one page-level language direction and retries unchanged prose outside the batch', async () => {
    const source = 'Mr. Bennet replied that he had not heard the latest news.'
    const translate = vi.fn()
      .mockResolvedValueOnce(source)
      .mockResolvedValueOnce('班纳特先生回答说，他还没有听到最新消息。')
    const onTranslation = vi.fn()
    const onStatus = vi.fn()
    const coordinator = new PdfTranslationCoordinator({ translate, onTranslation, onStatus })

    await coordinator.start([block('dialogue', source)], 'Pride and Prejudice · page 5')

    expect(translate).toHaveBeenNthCalledWith(1, source, expect.any(String), expect.objectContaining({
      allowBatch: true,
      sourceLangHint: 'en',
      targetLangHint: 'zh-Hans',
    }))
    expect(translate).toHaveBeenNthCalledWith(2, source, expect.any(String), expect.objectContaining({
      allowBatch: false,
      useCache: false,
      sourceLangHint: 'en',
      targetLangHint: 'zh-Hans',
    }))
    expect(onTranslation).toHaveBeenCalledWith('dialogue', '班纳特先生回答说，他还没有听到最新消息。')
    expect(onStatus).toHaveBeenLastCalledWith({ total: 1, completed: 1, failed: 0, running: false })
  })

  it('counts repeatedly unchanged prose as failed instead of completed', async () => {
    const source = 'This complete sentence should not be reported as translated when it remains unchanged.'
    const translate = vi.fn(async () => source)
    const onTranslation = vi.fn()
    const onStatus = vi.fn()
    const coordinator = new PdfTranslationCoordinator({ translate, onTranslation, onStatus })

    await coordinator.start([block('body', source)], 'Novel · page 1')

    expect(translate).toHaveBeenCalledTimes(2)
    expect(onTranslation).not.toHaveBeenCalled()
    expect(onStatus).toHaveBeenLastCalledWith({ total: 1, completed: 0, failed: 1, running: false, failureReason: 'invalidResponse' })
  })
})

describe('PdfTranslationCoordinator retryFailed', () => {
  it('retries only the failed blocks, even after prefetching was cancelled', async () => {
    let broken = true
    const translate = vi.fn(async (text: string) => {
      if (broken && text === 'Two') throw new Error('Translation failed: 402 Payment Required')
      return `译文 ${text}`
    })
    const onTranslation = vi.fn()
    const onStatus = vi.fn()
    const coordinator = new PdfTranslationCoordinator({ translate, onTranslation, onStatus })
    await coordinator.start([block('a', 'One'), block('b', 'Two')], 'Paper · page 1')
    expect(onStatus).toHaveBeenLastCalledWith(expect.objectContaining({ completed: 1, failed: 1, failureReason: 'quota' }))

    broken = false
    coordinator.cancelPrefetch()
    translate.mockClear()
    await coordinator.retryFailed()
    expect(translate.mock.calls.map(([text]) => text)).toEqual(['Two'])
    expect(onTranslation).toHaveBeenLastCalledWith('b', '译文 Two')
    expect(onStatus).toHaveBeenLastCalledWith({ total: 2, completed: 2, failed: 0, running: false })

    translate.mockClear()
    await coordinator.retryFailed()
    expect(translate).not.toHaveBeenCalled()
  })
})

describe('PdfTranslationCoordinator prefetch', () => {
  function setup(translate: (text: string) => Promise<string>, getVariant?: () => string) {
    const spy = vi.fn(translate)
    const onTranslation = vi.fn()
    const onStatus = vi.fn()
    vi.mocked(cancelAllTranslations).mockClear()
    return { translate: spy, onTranslation, onStatus, coordinator: new PdfTranslationCoordinator({ translate: spy, onTranslation, onStatus, getVariant }) }
  }

  it('translates the next page in the background and reuses it on page turn', async () => {
    const { translate, onTranslation, onStatus, coordinator } = setup(async text => `译文：${text}`)
    await expect(coordinator.prefetch([block('b', 'Next page')], 'page 2')).resolves.toBe(true)
    expect(translate).toHaveBeenCalledWith('Next page', 'page 2', expect.objectContaining({ priority: 'background' }))
    expect(onTranslation).not.toHaveBeenCalled()
    expect(onStatus).not.toHaveBeenCalled()

    await coordinator.start([block('b', 'Next page')], 'page 2')
    expect(translate).toHaveBeenCalledTimes(1)
    expect(onTranslation).toHaveBeenCalledWith('b', '译文：Next page')
  })

  it('keeps an in-flight prefetch when the reader turns to that page', async () => {
    let finish!: (value: string) => void
    const { translate, onTranslation, coordinator } = setup(() => new Promise(resolve => { finish = resolve }))
    const prefetch = coordinator.prefetch([block('b', 'Next page')], 'page 2')
    coordinator.leavePage('page 2')
    const start = coordinator.start([block('b', 'Next page')], 'page 2')
    expect(cancelAllTranslations).not.toHaveBeenCalled()
    finish('下一页')
    await Promise.all([prefetch, start])
    expect(translate).toHaveBeenCalledTimes(1)
    expect(onTranslation).toHaveBeenCalledWith('b', '下一页')
  })

  it('drops requests that never settle after jumping elsewhere, then translates normally', async () => {
    const { translate, onTranslation, coordinator } = setup(async text => `译文：${text}`)
    translate.mockImplementationOnce(() => new Promise(() => {}))
    void coordinator.prefetch([block('b', 'Next page')], 'page 2')
    coordinator.leavePage('page 9')
    expect(cancelAllTranslations).toHaveBeenCalledTimes(1)
    await coordinator.start([block('b', 'Next page')], 'page 2')
    expect(translate).toHaveBeenCalledTimes(2)
    expect(onTranslation).toHaveBeenCalledWith('b', '译文：Next page')
  })

  it('retries a failed prefetch when the page is opened', async () => {
    const { translate, onStatus, coordinator } = setup(async text => `译文：${text}`)
    translate.mockRejectedValueOnce(new Error('quota'))
    await expect(coordinator.prefetch([block('b', 'Next page')], 'page 2')).resolves.toBe(false)
    await coordinator.start([block('b', 'Next page')], 'page 2')
    expect(translate).toHaveBeenLastCalledWith('Next page', 'page 2', expect.objectContaining({ priority: 'high' }))
    expect(onStatus).toHaveBeenLastCalledWith({ total: 1, completed: 1, failed: 0, running: false })
  })

  it('does not reuse a prefetch after the service changes or the document is reset', async () => {
    let variant = 'a'
    const { translate, coordinator } = setup(async text => `译文：${text}`, () => variant)
    await coordinator.prefetch([block('b', 'Next page')], 'page 2')
    variant = 'b'
    await coordinator.start([block('b', 'Next page')], 'page 2')
    expect(translate).toHaveBeenCalledTimes(2)
    variant = 'a'
    coordinator.reset()
    await coordinator.start([block('b', 'Next page')], 'page 2')
    expect(translate).toHaveBeenCalledTimes(3)
  })
})
