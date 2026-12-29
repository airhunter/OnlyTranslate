import fs from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockCanUseBatchTranslationForCurrentConfig = vi.hoisted(() => vi.fn(() => false))
const mockHasForegroundTranslationWork = vi.hoisted(() => vi.fn(() => false))
const mockCancelAllTranslations = vi.hoisted(() => vi.fn())
const mockInsertFailedTip = vi.hoisted(() => vi.fn())
const mockShowExtensionReloadedTip = vi.hoisted(() => vi.fn())
const mockConfig = vi.hoisted(() => ({
  translationScope: 'smart',
  on: true,
  service: 'microsoft',
  display: 1,
  style: 0,
  to: 'zh-Hans',
  bidirectionalTranslation: false,
  bidirectionalTarget: 'en',
  maxConcurrentTranslations: 6,
  model: {} as Record<string, string>,
  token: {} as Record<string, string>,
  customProviders: []
}))

vi.mock('@/entrypoints/utils/config', () => ({
  config: mockConfig
}))

vi.mock('@/entrypoints/utils/translateApi', () => ({
  canUseBatchTranslationForCurrentConfig: mockCanUseBatchTranslationForCurrentConfig,
  cancelAllTranslations: mockCancelAllTranslations,
  hasForegroundTranslationWork: mockHasForegroundTranslationWork,
  isExtensionContextInvalidatedError: vi.fn((error: unknown) => {
    return error instanceof Error && /extension context invalidated|receiving end does not exist/i.test(error.message)
  }),
  isTranslationCancelledError: vi.fn((error: unknown) => {
    return error instanceof Error && error.name === 'TranslationCancelledError'
  }),
  translateText: vi.fn()
}))

vi.mock('@/entrypoints/utils/icon', () => ({
  insertFailedTip: mockInsertFailedTip,
  insertLoadingSpinner: vi.fn(() => ({ remove: vi.fn() })),
  showExtensionReloadedTip: mockShowExtensionReloadedTip
}))

vi.mock('@/entrypoints/utils/translationDirection', () => ({
  shouldTranslateText: vi.fn(() => true),
  resolveTranslationDirection: vi.fn(() => ({ sourceLang: 'en', targetLang: mockConfig.to, shouldTranslate: true }))
}))

vi.mock('element-plus', () => ({
  ElMessage: {
    error: vi.fn(),
    success: vi.fn()
  }
}))

import { autoTranslateEnglishPage, collectDynamicTranslationNodes, handleBilingualTranslation, handleBtnTranslation, handleSingleTranslation, handleTranslation, originalContents, resolveAutoTranslateTarget, restoreOriginalContent } from '@/entrypoints/main/trans'
import { DIRECT_TEXT_TARGET_ATTR, getTranslatableText, getTranslatableTextWithProtectedInline, grabAllNode, grabNode, isNumericContent } from '@/entrypoints/main/dom'
import { collectTranslationTargets, resolveAutoTranslationTargetAsync } from '@/entrypoints/main/translationTarget/collect'
import { getBilingualAppendTarget } from '@/entrypoints/main/translationTarget/decision'
import { getDynamicTranslationScanRoot } from '@/entrypoints/main/translationTarget/dynamic'
import { createScanContext } from '@/entrypoints/main/translationTarget/scanContext'
import {
  BILINGUAL_CONTENT_CLASS,
  BILINGUAL_TEXT_CLASS,
  BILINGUAL_WRAPPER_CLASS,
  TRANSLATED_ATTR,
  TRANSLATED_ID_ATTR
} from '@/entrypoints/main/translationTarget/constants'
import { siteProfiles } from '@/entrypoints/main/siteProfiles'
import { RATE_LIMIT_NOTICE_ID } from '@/entrypoints/main/rateLimitNotice'
import { translateText } from '@/entrypoints/utils/translateApi'
import { resolveTranslationDirection, shouldTranslateText } from '@/entrypoints/utils/translationDirection'
import { cache } from '@/entrypoints/utils/cache'
import { invalidateContentFilterCache } from '@/entrypoints/utils/contentFilter'
import { PAGE_TRANSLATION_STATUS_MESSAGE, readPageTranslationStatus } from '@/entrypoints/utils/pageTranslationStatus'

describe('resolveAutoTranslateTarget behavior', () => {
  const originalLocation = window.location
  const originalDocumentLocation = document.location
  const realMutationObserver = window.MutationObserver

  beforeEach(() => {
    document.body.innerHTML = ''
    document.title = ''
    mockConfig.translationScope = 'smart'
    mockConfig.on = true
    mockConfig.service = 'microsoft'
    mockConfig.display = 1
    mockConfig.style = 0
    mockConfig.to = 'zh-Hans'
    mockConfig.bidirectionalTranslation = false
    mockConfig.bidirectionalTarget = 'en'
    mockConfig.maxConcurrentTranslations = 6
    mockConfig.model = {}
    mockConfig.token = {}
    mockConfig.customProviders = []
    mockCanUseBatchTranslationForCurrentConfig.mockReturnValue(false)
    mockHasForegroundTranslationWork.mockReturnValue(false)
    vi.clearAllMocks()
    vi.mocked(shouldTranslateText).mockReturnValue(true)
    vi.useRealTimers()
    Object.defineProperty(window, 'location', {
      value: originalLocation,
      configurable: true
    })
    Object.defineProperty(document, 'location', {
      value: originalDocumentLocation,
      configurable: true
    })
  })

  it.each(['smart', 'full'])('preserves the Hacker News comment layout in %s bilingual mode', async scope => {
    const url = new URL('https://news.ycombinator.com/item?id=50572503')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    Object.defineProperty(document, 'location', { value: url, configurable: true })
    mockConfig.translationScope = scope
    document.body.innerHTML = '<div class="comment"><div class="commtext">&gt; <i>Quoted words</i><p>See <a href="/details">example.com</a> for details.</p><p>1. Run <code>start()</code> first.</p><pre><code>blockOnly();\n  indentation();</code></pre><p>2. Check the result.</p><p translate="no">Protected text.</p></div><div class="reply"><a href="/reply">reply</a></div></div>'
    const host = document.querySelector<HTMLElement>('.commtext')!
    const reply = document.querySelector('.reply a')
    const originalChildren = [...host.childNodes]
    const staleCache = vi.spyOn(cache, 'localGet').mockReturnValue('没有段落的旧译文')
    vi.mocked(translateText).mockImplementation(async source => source
      .replace('Quoted words', '原文引用')
      .replace('See example.com for details.', '详见 example.com。')
      .replace('Run ', '先运行 ')
      .replace(' first.', '。')
      .replace('Check the result.', '检查结果。'))

    try {
      await handleBilingualTranslation(host, false)
      expect(translateText).toHaveBeenCalledOnce()
      const [request] = vi.mocked(translateText).mock.calls[0]
      expect(request).toBe('⟦0⟧Quoted words⟦1⟧See example.com for details.⟦2⟧Run ⟦3⟧ first.⟦4⟧Check the result.')
      expect(staleCache).not.toHaveBeenCalled()
      const translation = host.querySelector(`.${BILINGUAL_TEXT_CLASS}`)!
      expect(translation.querySelector('i')?.textContent).toBe('原文引用')
      expect(translation.textContent?.startsWith('> ')).toBe(true)
      expect([...translation.querySelectorAll('.only-translate-bilingual-paragraph')].map(p => p.textContent)).toEqual([
        '详见 example.com。', '1. 先运行 start()。', '2. 检查结果。'
      ])
      expect([...translation.querySelectorAll('code')].map(code => code.textContent)).toEqual(['start()'])
      expect(host.querySelector('pre')?.textContent).toBe('blockOnly();\n  indentation();')
      expect(host.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}`)).toHaveLength(1)
      expect(host.lastElementChild?.classList.contains(BILINGUAL_CONTENT_CLASS)).toBe(true)
      expect(host.nextElementSibling?.querySelector('a')).toBe(reply)
    } finally {
      staleCache.mockRestore()
      restoreOriginalContent()
    }
    expect([...host.childNodes]).toEqual(originalChildren)
  })

  it.each([true, false])('retries missing Hacker News paragraph boundaries with line breaks (recovers: %s)', async recovers => {
    const url = new URL('https://news.ycombinator.com/item?id=50572503')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    Object.defineProperty(document, 'location', { value: url, configurable: true })
    document.body.innerHTML = '<div class="comment"><div class="commtext">First paragraph.<p>1. Call <code>start()</code> later.</p></div></div>'
    const host = document.querySelector<HTMLElement>('.commtext')!
    vi.mocked(translateText).mockResolvedValueOnce('被拼接的译文。').mockImplementationOnce(async source => recovers
      ? source.replace('First paragraph.', '第一段。').replace('Call ', '然后调用 ').replace(' later.', '。')
      : '仍然缺少边界。')

    try {
      await handleBilingualTranslation(host, false)
      expect(translateText).toHaveBeenCalledTimes(2)
      const [retry, , options] = vi.mocked(translateText).mock.calls[1]
      expect(retry).toBe('First paragraph.\n⟦0⟧\nCall \n⟦1⟧\n later.')
      expect(options?.useCache).toBe(false)
      if (recovers) {
        expect(host.querySelector('.only-translate-bilingual-paragraph')?.textContent).toBe('1. 然后调用 start()。')
        expect(mockInsertFailedTip).not.toHaveBeenCalled()
      } else {
        expect(host.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
        expect(mockInsertFailedTip).toHaveBeenCalledOnce()
      }
    } finally {
      restoreOriginalContent()
    }
  })

  it('translates Hacker News comments containing a literal numbered boundary', async () => {
    const url = new URL('https://news.ycombinator.com/item?id=50572503')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    Object.defineProperty(document, 'location', { value: url, configurable: true })
    document.body.innerHTML = '<div class="comment"><div class="commtext">The symbol ⟦0⟧ marks a boundary.<pre>sample code</pre><p>It is part of the example.</p></div></div>'
    const host = document.querySelector<HTMLElement>('.commtext')!
    vi.mocked(translateText).mockResolvedValue('符号 ⟦0⟧ 标记边界。它是示例的一部分。')

    try {
      await handleBilingualTranslation(host, false)
      expect(translateText).toHaveBeenCalledOnce()
      const [request] = vi.mocked(translateText).mock.calls[0]
      expect(request).toContain('The symbol ⟦0⟧ marks a boundary.')
      expect(request).toContain('It is part of the example.')
      expect(request).not.toContain('sample code')
      expect(host.querySelector(`.${BILINGUAL_TEXT_CLASS}`)?.textContent).toBe('符号 ⟦0⟧ 标记边界。它是示例的一部分。')
    } finally {
      restoreOriginalContent()
    }
  })

  it.each([1, 0])('translates PoTown product prose without changing cart controls and restores its structure (display %s)', async display => {
    const url = new URL('https://www.potownstore.com/prismatic-evolutions-super-premium-collection-ptcgl-code')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    Object.defineProperty(document, 'location', { value: url, configurable: true })
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/potown-product.html', 'utf8')
    invalidateContentFilterCache(document.body)
    invalidateContentFilterCache(document.documentElement)
    mockConfig.display = display
    vi.mocked(translateText).mockResolvedValue('这是完整的商品说明译文。')
    const form = document.querySelector<HTMLFormElement>('#add')!
    const quantity = document.querySelector<HTMLInputElement>('#quantity')!
    const cartButton = document.querySelector<HTMLButtonElement>('#Add')!
    const onClick = vi.fn()
    cartButton.addEventListener('click', onClick)
    quantity.value = '3'
    const originalHTML = form.innerHTML
    const description = form.querySelector('[itemprop="description"]')!
    const originalList = description.querySelector('ul')!

    try {
      const target = resolveAutoTranslateTarget('smart')
      const firstParagraph = target.nodes.find(node => getTranslatableText(node).includes('The PTCG Live game limits'))!
      expect(getTranslatableText(firstParagraph)).toContain('4 code limit you can redeem.')
      expect(getTranslatableText(firstParagraph)).toContain('Trainers Points instead of cards.')
      expect(firstParagraph.querySelector('[style*="color:red"]')).not.toBeNull()
      const again = resolveAutoTranslateTarget('smart')
      expect(again.nodes).toEqual(target.nodes)
      for (const node of target.nodes) {
        if (display === 1) await handleBilingualTranslation(node as HTMLElement, false)
        else await handleSingleTranslation(node as HTMLElement, false)
      }
      expect(description.textContent).toContain('这是完整的商品说明译文。')
      expect(document.querySelector('#product-title')?.textContent).toContain('这是完整的商品说明译文。')
      expect(form.querySelector('#quantity')).toBe(quantity)
      expect(form.querySelector('#Add')).toBe(cartButton)
      expect(quantity.value).toBe('3')
      cartButton.click()
      expect(onClick).toHaveBeenCalledOnce()
      expect(cartButton.textContent).toBe('Add to Cart')
      expect(description.querySelector('ul')).toBe(originalList)
      expect(originalList.children).toHaveLength(2)
      expect(document.querySelector('#notify-modal')?.textContent).not.toContain('这是完整的商品说明译文。')
    } finally {
      restoreOriginalContent()
    }
    const restored = form.cloneNode(true) as Element
    restored.querySelectorAll('[class=""]').forEach(node => node.removeAttribute('class'))
    expect(restored.innerHTML).toBe(originalHTML)
    expect(form.querySelector('#quantity')).toBe(quantity)
    expect(form.querySelector('#Add')).toBe(cartButton)
    expect(form.querySelector('a[href="mailto:support@potownstore.com"]')).not.toBeNull()
  })

  it.each([1, 0])('recovers semantic product descriptions outside the main root, including dynamic paragraphs (display %s)', async display => {
    const url = new URL('https://shop.example.org/products/keyboard')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    Object.defineProperty(document, 'location', { value: url, configurable: true })
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/semantic-product-form.html', 'utf8')
    invalidateContentFilterCache(document.body)
    invalidateContentFilterCache(document.documentElement)
    mockConfig.display = display
    vi.mocked(translateText).mockImplementation(async origin => origin.split(/(__ONLY_TRANSLATE_(?:SLOT_\d+|INLINE_\d+_[a-z0-9]+)__)/g)
      .map(part => part.startsWith('__ONLY_TRANSLATE_') ? part : part.replace(/[A-Za-z]+/g, '商品说明的中文译文。')).join(''))
    const description = document.querySelector<HTMLElement>('section[itemprop~="description"]')!
    const originalHTML = description.innerHTML
    const button = document.querySelector('#buy')!
    const manual = document.querySelector('#manual-link')!
    const target = resolveAutoTranslateTarget('smart')
    const dynamic = document.createElement('p')
    dynamic.innerHTML = '<strong>New details:</strong> The keyboard supports wireless connections and multiple languages.'
    description.append(dynamic)
    const dynamicTargets = collectDynamicTranslationNodes(dynamic, document.querySelector('main')!, 'smart', target.grabOptions)
    expect(dynamicTargets).toContain(dynamic)
    expect(collectDynamicTranslationNodes(button, document.querySelector('main')!, 'smart', target.grabOptions)).toEqual([])
    try {
      for (const node of [...target.nodes, dynamic]) {
        if (display === 1) await handleBilingualTranslation(node as HTMLElement, false)
        else await handleSingleTranslation(node as HTMLElement, false)
      }
      expect(dynamic.textContent).toContain('商品说明的中文译文。')
      expect(document.querySelector('#buy')).toBe(button)
      expect(button.textContent).toBe('Buy this product')
      expect(document.querySelector('#offer-copy')?.textContent).not.toContain('商品说明的中文译文。')
      expect(document.querySelector('#review-copy')?.textContent).not.toContain('商品说明的中文译文。')
      if (display === 1) expect(document.querySelector('#manual-link')).toBe(manual)
    } finally {
      restoreOriginalContent()
      dynamic.remove()
    }
    const restored = description.cloneNode(true) as Element
    restored.querySelectorAll('[class=""]').forEach(node => node.removeAttribute('class'))
    expect(restored.innerHTML).toBe(originalHTML)
  })

  it.each([1, 0])('translates and restores a recovered title introduction without including its action (display %s)', async display => {
    const url = new URL('https://www.ontario.ca/page/ministry-natural-resources')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    Object.defineProperty(document, 'location', { value: url, configurable: true })
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/primary-heading-introduction.html', 'utf8')
    invalidateContentFilterCache(document.body)
    invalidateContentFilterCache(document.documentElement)
    mockConfig.display = display
    vi.mocked(translateText).mockResolvedValue('保护安大略省的生物多样性，支持自然资源与户外活动。')
    const introduction = document.querySelector<HTMLElement>('#page-introduction')!
    const action = document.querySelector<HTMLAnchorElement>('#page-action a')!
    const sourceHTML = introduction.innerHTML
    const target = resolveAutoTranslateTarget('smart')
    expect(target.contentRoot.contains(introduction)).toBe(false)
    expect(target.nodes).toContain(introduction)
    expect(target.nodes.some(node => node.contains(action))).toBe(false)
    const onClick = vi.fn((event: Event) => event.preventDefault())
    action.addEventListener('click', onClick)
    const dynamic = document.createElement('p')
    dynamic.textContent = 'The ministry protects wildlife and natural habitats while supporting outdoor activities across the province.'
    introduction.parentElement!.append(dynamic)
    try {
      const dynamicTargets = collectDynamicTranslationNodes(dynamic, target.contentRoot, 'smart', target.grabOptions)
      expect(dynamicTargets).toContain(dynamic)
      for (const node of [introduction, dynamic]) {
        if (display === 1) await handleBilingualTranslation(node, false)
        else await handleSingleTranslation(node, false)
        expect(node.textContent).toContain('保护安大略省的生物多样性')
      }
      expect(vi.mocked(translateText).mock.calls.map(call => call[0]).join(' ')).not.toContain('Get an Outdoors Card')
      expect(document.querySelector('#page-action a')).toBe(action)
      expect(action.getAttribute('href')).toBe('/page/get-outdoors-card')
      action.click()
      expect(onClick).toHaveBeenCalledOnce()
    } finally {
      restoreOriginalContent()
      dynamic.remove()
    }
    expect(introduction.innerHTML).toBe(sourceHTML)
    expect(introduction.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
  })

  it.each([undefined, 1])('recovers unlabelled title introductions without including UI (supplemental budget %s)', supplementalBudget => {
    const url = new URL('https://example.org/public-programs')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    document.body.innerHTML = `
      <main>
        <header><h1>Public programs and services</h1><div><div><p id="unlabelled-intro">We protect natural habitats and support outdoor recreation while providing programs and services for communities across the province.</p><p><a href="/apply">Apply now</a></p></div></div></header>
        <section id="reading-root"><p>Our programs include wildlife management and protection of natural habitats across the province.</p></section>
      </main>
      ${['nav', 'aside', 'form', 'dialog'].map(tag => `<${tag}><h1>Other services</h1><div><p id="${tag}-intro">This unrelated introduction contains enough words to resemble reading content but belongs to a protected interface area.</p></div></${tag}>`).join('')}
      <section class="newsletter"><h1>Subscribe to our newsletter</h1><div><p id="promo-intro">Join our mailing list for weekly news and special offers about the services available across the province.</p><a href="/subscribe">Subscribe</a></div></section>
      <section hidden><h1>Hidden introduction</h1><div><p id="hidden-intro">This introductory paragraph must stay hidden even though it has a heading and enough readable text.</p></div></section>
      <section translate="no"><h1>Protected introduction</h1><div><p id="protected-intro">This introductory paragraph must stay untranslated because its author explicitly requested that it be protected.</p></div></section>
    `
    const root = document.querySelector('#reading-root')!
    const scanContext = createScanContext({ supplementalBudget })
    const targets = collectTranslationTargets(root, {
      mode: 'smart', scope: 'smart', contentRoot: root, grabOptions: { scanContext }
    }, { includeSupplemental: true })
      .map(decision => decision.target)
    if (supplementalBudget === 1) {
      expect(scanContext.stats.budgetExceeded).toBe(true)
      expect(scanContext.stats.budgetDeferredReadingSubtrees).toBeGreaterThan(0)
    }
    // A genuinely exhausted budget records deferred work; it must not trigger an unbudgeted rescue scan.
    if (supplementalBudget === undefined) expect(targets).toContain(document.querySelector('#unlabelled-intro'))
    const text = targets.map(node => getTranslatableText(node)).join(' ')
    // Aside is a weak region signal; this sample contains readable prose and no
    // control/promotion evidence. Other interface/protected samples remain excluded;
    // the dialog here is closed, so it is excluded as invisible rather than as a container.
    if (supplementalBudget === undefined) expect(targets).toContain(document.querySelector('#aside-intro'))
    expect(text).not.toMatch(/Apply now|mailing list|must stay hidden|must stay untranslated/)
    for (const tag of ['nav', 'form', 'dialog']) expect(targets).not.toContain(document.querySelector(`#${tag}-intro`))
  })

  it('uses the source text color for a bilingual translation of an Apple dark store card', async () => {
    const url = new URL('https://www.apple.com/store')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    Object.defineProperty(document, 'location', { value: url, configurable: true })
    document.body.innerHTML = `
      <div class="rf-ccard rf-ccard-darkbg">
        <div id="dark-card-copy" class="rf-ccard-content-info" style="color: rgb(29, 29, 31)">
          <h3>NEW</h3>
          <div>iPhone 18 Pro</div>
          <div class="rf-ccard-content-desc">
            <span class="rf-ccard-content-desccontent" style="color: rgb(255, 255, 255)">The ultimate performance and camera of any iPhone.</span>
          </div>
        </div>
      </div>
      <div class="rf-ccard">
        <div id="light-card-copy" class="rf-ccard-content-info" style="color: rgb(29, 29, 31)">
          <span class="rf-ccard-content-desccontent">Hello, hello.</span>
        </div>
      </div>
      <div class="rf-ccard rf-ccard-darkbg">
        <span id="full-card-copy" class="rf-ccard-content-desccontent" style="color: rgb(255, 255, 255)">Another white description.</span>
      </div>
    `
    vi.mocked(translateText).mockResolvedValue('这是商品卡片的译文。')

    await handleBilingualTranslation(document.querySelector<HTMLElement>('#dark-card-copy')!, false)
    await handleBilingualTranslation(document.querySelector<HTMLElement>('#light-card-copy')!, false)
    mockConfig.translationScope = 'full'
    await handleBilingualTranslation(document.querySelector<HTMLElement>('#full-card-copy')!, false)

    expect(document.querySelector<HTMLElement>('#dark-card-copy .only-translate-bilingual-text')?.style.color)
      .toBe('rgb(255, 255, 255)')
    expect(document.querySelector<HTMLElement>('#light-card-copy .only-translate-bilingual-text')?.style.color)
      .toBe('')
    expect(document.querySelector<HTMLElement>('#full-card-copy .only-translate-bilingual-text')?.style.color)
      .toBe('')
  })

  it('translates Google AI Mode answers as complete paragraphs below their inline source text', async () => {
    const url = new URL('https://www.google.com/search?q=recent+book+in+uk&udm=50')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    Object.defineProperty(document, 'location', { value: url, configurable: true })
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/google-ai-mode-inline-answer.html', 'utf8')
    invalidateContentFilterCache(document.body)
    invalidateContentFilterCache(document.documentElement)
    const answer = document.querySelector<HTMLElement>('#answer-while')!
    const release = document.querySelector<HTMLElement>('#answer-release')!
    const bullet = document.querySelector<HTMLElement>('#answer-bullet')!
    const inlineBookTitle = document.querySelector('#book-title')!
    const bulletLink = document.querySelector('#bullet-link')!
    for (const block of [answer, release, bullet]) {
      block.querySelector('.notranslate')!.setAttribute('data-google-citation', 'x'.repeat(5000))
      expect(block.outerHTML.length).toBeGreaterThan(4096)
    }

    const targets = resolveAutoTranslateTarget('full').nodes
    expect(targets).toContain(answer)
    expect(targets).toContain(release)
    expect(targets).toContain(bullet)
    expect(targets).not.toContain(inlineBookTitle)
    const smartTargets = resolveAutoTranslateTarget('smart').nodes
    expect(smartTargets).toContain(answer)
    expect(smartTargets).toContain(release)
    expect(smartTargets).toContain(bullet)
    expect(getTranslatableText(release)).toContain('is scheduled for global release on September 22, 2026')
    expect(getTranslatableText(release)).not.toContain('Wikipedia')
    expect(getTranslatableText(answer)).toContain('Prince Harry and Meghan Markle have become heavily intertwined')
    expect(getTranslatableText(answer)).not.toContain('Related results')
    expect(getTranslatableText(bullet)).toContain('Spencer has publicly doubled down')
    expect(getTranslatableText(bullet)).not.toContain('BBC +3')

    const dynamicTargets = collectDynamicTranslationNodes(
      document.querySelector('#intro-fragment')!, document.body, 'smart'
    )
    expect(dynamicTargets).toContain(answer)
    expect(dynamicTargets).not.toContain(document.querySelector('#intro-fragment'))
    expect(collectDynamicTranslationNodes(bulletLink, document.body, 'smart')).toContain(bullet)

    vi.mocked(translateText).mockImplementation(async origin =>
      origin.includes('The Palace Fires Back')
        ? '王室作出了回应。'
        : origin.includes('is scheduled for global release')
          ? '该书定于2026年9月22日发行。'
          : '这本书与哈里王子和梅根的关系。'
    )
    await handleBilingualTranslation(answer, false)

    expect(translateText).toHaveBeenCalledWith(
      expect.stringContaining('Prince Harry and Meghan Markle have become heavily intertwined'),
      expect.any(Object), expect.any(Object)
    )
    const insertion = answer.querySelector<HTMLElement>(`:scope > .${BILINGUAL_CONTENT_CLASS}`)
    expect(insertion).toBe(answer.lastElementChild)
    expect(insertion?.firstElementChild?.tagName).toBe('BR')
    expect(insertion?.textContent).toContain('这本书与哈里王子和梅根的关系。')
    expect(document.querySelector('#book-title')).toBe(inlineBookTitle)

    await handleBilingualTranslation(release, false)
    const releaseInsertion = release.querySelector<HTMLElement>(`:scope > .${BILINGUAL_CONTENT_CLASS}`)
    expect(releaseInsertion).toBe(release.lastElementChild)
    expect(releaseInsertion?.firstElementChild?.tagName).toBe('BR')
    expect(releaseInsertion?.textContent).toContain('该书定于2026年9月22日发行。')
    expect(release.querySelector('#release-date')?.textContent).toBe('September 22, 2026')

    await handleBilingualTranslation(bullet, false)
    const bulletInsertion = bullet.querySelector<HTMLElement>(`:scope > .${BILINGUAL_CONTENT_CLASS}`)
    expect(bulletInsertion).toBe(bullet.lastElementChild)
    expect(bulletInsertion?.firstElementChild?.tagName).toBe('BR')
    expect(bulletInsertion?.textContent).toContain('王室作出了回应。')
    expect(document.querySelector('#bullet-link')).toBe(bulletLink)
  })

  it('translates button text through the shared translateText entrypoint', async () => {
    vi.mocked(translateText).mockResolvedValue('开始操作')
    document.body.innerHTML = `<p>Choose <button id="action">Start action</button> when ready.</p>`

    const button = document.querySelector('#action') as HTMLElement
    handleBtnTranslation(button)
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(translateText).toHaveBeenCalledWith('Start action', {
      scene: 'hover',
      title: document.title,
    }, expect.objectContaining({
      diagnostics: expect.objectContaining({ scene: 'hover' }),
    }))
    expect(button.innerText).toBe('开始操作')
  })

  it('allows batching only for automatic webpage translation targets', async () => {
    class ImmediateIntersectionObserver {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }
    class NoopMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }

    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', NoopMutationObserver)
    vi.mocked(translateText).mockResolvedValue('译文')
    document.body.innerHTML = `
      <main>
        <article>
          <h1>Batch Translation Queue</h1>
          <p>Teams use automatic webpage translation to process several readable paragraphs.</p>
          <p>The queue can combine compatible requests without changing page insertion behavior.</p>
        </article>
      </main>
    `

    try {
      autoTranslateEnglishPage('smart')
      await new Promise(resolve => setTimeout(resolve, 0))

      expect(vi.mocked(translateText).mock.calls.some(([, , options]) => {
        return options?.allowBatch === true && options.priority === 'high'
      })).toBe(true)
    } finally {
      restoreOriginalContent()
    }
  })

  it('keeps initial automatic targets visibility-gated when batch is supported', async () => {
    const observedTargets: Element[] = []
    class PassiveIntersectionObserver {
      observe(target: Element) {
        observedTargets.push(target)
      }
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }
    class NoopMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }

    mockCanUseBatchTranslationForCurrentConfig.mockReturnValue(true)
    vi.stubGlobal('IntersectionObserver', PassiveIntersectionObserver)
    vi.stubGlobal('MutationObserver', NoopMutationObserver)
    vi.mocked(translateText).mockResolvedValue('译文')
    document.body.innerHTML = `
      <main>
        <article>
          <h1>Batch Translation Queue</h1>
          <p>Automatic webpage translation should send collected page targets into the batch queue.</p>
          <p>It should not wait for every paragraph to become visible one at a time.</p>
        </article>
      </main>
    `

    try {
      autoTranslateEnglishPage('smart')
      await new Promise(resolve => setTimeout(resolve, 0))

      expect(observedTargets.length).toBeGreaterThan(0)
      expect(translateText).not.toHaveBeenCalled()
    } finally {
      restoreOriginalContent()
    }
  })

  it('starts non-visible initial targets as one-at-a-time background translations', async () => {
    vi.useFakeTimers()
    class PassiveIntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }
    class NoopMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }

    let resolveTranslation!: (value: string) => void
    mockConfig.maxConcurrentTranslations = 3
    mockCanUseBatchTranslationForCurrentConfig.mockReturnValue(true)
    vi.stubGlobal('IntersectionObserver', PassiveIntersectionObserver)
    vi.stubGlobal('MutationObserver', NoopMutationObserver)
    vi.mocked(translateText).mockReturnValue(new Promise(resolve => {
      resolveTranslation = resolve
    }))
    document.body.innerHTML = `
      <main>
        <article>
          <h1>Background Translation Queue</h1>
          <p>The first hidden paragraph can be translated after visible work is idle.</p>
          <p>The second hidden paragraph waits until the first background task finishes.</p>
        </article>
      </main>
    `

    try {
      autoTranslateEnglishPage('smart')
      await vi.advanceTimersByTimeAsync(1000)

      const backgroundCalls = vi.mocked(translateText).mock.calls.filter(([, , options]) => {
        return options?.priority === 'background'
      })
      expect(backgroundCalls).toHaveLength(1)
      expect(backgroundCalls[0][2]).toMatchObject({
        allowBatch: true,
        priority: 'background'
      })

      await vi.advanceTimersByTimeAsync(1000)
      expect(vi.mocked(translateText).mock.calls.filter(([, , options]) => {
        return options?.priority === 'background'
      })).toHaveLength(1)

      resolveTranslation('后台译文')
      await vi.advanceTimersByTimeAsync(250)

      expect(vi.mocked(translateText).mock.calls.filter(([, , options]) => {
        return options?.priority === 'background'
      })).toHaveLength(2)
    } finally {
      restoreOriginalContent()
      vi.useRealTimers()
    }
  })

  it('submits background translations even while foreground work is active', async () => {
    vi.useFakeTimers()
    class PassiveIntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }
    class NoopMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }

    mockCanUseBatchTranslationForCurrentConfig.mockReturnValue(true)
    mockHasForegroundTranslationWork.mockReturnValue(true)
    vi.stubGlobal('IntersectionObserver', PassiveIntersectionObserver)
    vi.stubGlobal('MutationObserver', NoopMutationObserver)
    vi.mocked(translateText).mockResolvedValue('后台译文')
    document.body.innerHTML = `
      <main>
        <article>
          <h1>Background Translation Priority</h1>
          <p>The hidden paragraph should still enter the background queue.</p>
        </article>
      </main>
    `

    try {
      autoTranslateEnglishPage('smart')
      await vi.advanceTimersByTimeAsync(1000)

      expect(vi.mocked(translateText).mock.calls.some(([, , options]) => {
        return options?.allowBatch === true && options.priority === 'background'
      })).toBe(true)
    } finally {
      restoreOriginalContent()
      vi.useRealTimers()
    }
  })

  it('submits multiple non-visible background translations with reserved foreground capacity', async () => {
    vi.useFakeTimers()
    class PassiveIntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }
    class NoopMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }

    mockCanUseBatchTranslationForCurrentConfig.mockReturnValue(true)
    vi.stubGlobal('IntersectionObserver', PassiveIntersectionObserver)
    vi.stubGlobal('MutationObserver', NoopMutationObserver)
    vi.mocked(translateText).mockReturnValue(new Promise(() => {}))
    document.body.innerHTML = `
      <main>
        <article>
          <h1>Background Translation Window</h1>
          <p>The first hidden paragraph should enter the background queue.</p>
          <p>The second hidden paragraph should enter the background queue.</p>
          <p>The third hidden paragraph should enter the background queue.</p>
          <p>The fourth hidden paragraph should enter the background queue.</p>
          <p>The fifth hidden paragraph should wait for a reserved foreground slot.</p>
        </article>
      </main>
    `

    try {
      autoTranslateEnglishPage('smart')
      await vi.advanceTimersByTimeAsync(1000)

      expect(vi.mocked(translateText).mock.calls.filter(([, , options]) => {
        return options?.priority === 'background'
      })).toHaveLength(4)
    } finally {
      restoreOriginalContent()
      vi.useRealTimers()
    }
  })

  it('collects visible detail text after an expandable card opens outside the primary content root', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://ynarwal.github.io/how-llms-work/'),
      configurable: true
    })
    document.body.innerHTML = `
      <style>
        .pipeline-node:not(.active) .pn-detail { display: none; }
      </style>
      <main id="lesson">
        <article id="lesson-body">
          <h1>Downloading the Internet</h1>
          <p>The first step is collecting an enormous amount of text from public web pages.</p>
        </article>
        <aside>
          <div id="late-card" class="pipeline-node active" data-stage="2" role="button" aria-expanded="true" aria-label="Text Extraction - click to expand">
            <div id="late-title" class="pn-title">Text Extraction</div>
            <div id="late-sub" class="pn-sub">HTML to clean text - Remove navigation and CSS</div>
            <div id="late-detail" class="pn-detail">Raw HTML contains div tags, CSS, JavaScript, navigation menus, and ads. Parsers extract just the meaningful text content.</div>
          </div>
        </aside>
      </main>
    `

    const nodes = collectDynamicTranslationNodes(
      document.querySelector('#late-card')!,
      document.querySelector('#lesson-body')!,
      'smart'
    )
    const ids = nodes.map(node => node.id)

    expect(ids).toContain('late-card')
    expect(ids).not.toContain('late-detail')
  })

  it('appends bilingual text inside the visible detail area of an expanded card', async () => {
    vi.mocked(translateText).mockResolvedValue('原始 HTML 包含 div 标签、CSS、JavaScript、导航菜单和广告。解析器只提取有意义的文本内容。')
    document.body.innerHTML = `
      <div id="late-card" class="pipeline-node active" role="button" aria-expanded="true">
        <div class="pn-title">Text Extraction</div>
        <div class="pn-sub">HTML to clean text - Remove navigation and CSS</div>
        <div id="late-detail" class="pn-detail">Raw HTML contains div tags, CSS, JavaScript, navigation menus, and ads. Parsers extract just the meaningful text content.</div>
      </div>
    `

    handleBilingualTranslation(document.querySelector('#late-card')!, false)
    await new Promise(resolve => setTimeout(resolve, 0))

    const detail = document.querySelector('#late-detail')!
    const translation = detail.querySelector('.only-translate-bilingual-content')

    expect(translation?.textContent).toContain('原始 HTML')
    expect(document.querySelector('#late-card > .only-translate-bilingual-content')).toBeNull()
  })

  it('keeps Wikipedia paragraphs whole when inline metadata exceeds the markup size limit', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://en.wikipedia.org/wiki/Jordan'),
      configurable: true
    })
    document.body.innerHTML = `
      <main>
        <div class="mw-parser-output">
          <h1 id="wiki-title">Jordan</h1>
          <p id="wiki-lead">
            <b id="wiki-country">Jordan</b>,
            <sup id="wiki-reference"><a href="#cite_note-a">[a]</a></sup>
            officially the <b>Hashemite Kingdom of Jordan</b>, is a country in the
            <a id="wiki-region" href="/wiki/Southern_Levant">Southern Levant</a>
            region of West Asia. Jordan is bordered by Syria to the north and Iraq to the east.
          </p>
        </div>
      </main>
    `

    document.querySelector('#wiki-reference')?.setAttribute(
      'data-mw',
      JSON.stringify({ body: 'x'.repeat(5000) })
    )

    const paragraph = document.querySelector('#wiki-lead')!
    const target = resolveAutoTranslateTarget('smart')
    const paragraphTargets = target.nodes.filter(node => node === paragraph || paragraph.contains(node))

    expect(paragraph.outerHTML.length).toBeGreaterThan(4096)
    expect(paragraphTargets).toEqual([paragraph])
  })

  it('inserts Medium multi-paragraph blockquote translations after their matching paragraphs', async () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://medium.com/@sebastiancarlos/the-tech-market-situation-is-crazy-ec49ea772903'),
      configurable: true
    })
    document.body.innerHTML = `
      <main>
        <article>
          <h1>Then They Came For The Programmers</h1>
          <blockquote id="quote">
            <p id="quote-line-1">First they came for the Em Dashes, and I did not speak out — Because I was not an Em Dash.</p>
            <p id="quote-line-2">Then they came for the artists, and I did not speak out — Because I was not an artist.</p>
            <p id="quote-line-3">Then they came for the writers, and I did not speak out — Because I was not a writer.</p>
            <p id="quote-line-4">Then they came for the programmers, and there was no one left to speak for me.</p>
          </blockquote>
          <p>The article continues with enough ordinary prose to keep the quotation inside the detected reading content.</p>
        </article>
      </main>
    `

    const quote = document.querySelector<HTMLElement>('#quote')!
    const paragraphs = Array.from(quote.querySelectorAll<HTMLElement>(':scope > p'))
    const target = resolveAutoTranslateTarget('smart')
    const quoteTargets = target.nodes.filter(node => quote.contains(node))
    const translations = ['第一句译文', '第二句译文', '第三句译文', '第四句译文']
    vi.mocked(translateText).mockImplementation(async origin => {
      const index = paragraphs.findIndex(paragraph => paragraph.textContent === origin)
      return translations[index] ?? '译文'
    })

    expect(quoteTargets).toEqual(paragraphs)

    await Promise.all(paragraphs.map(paragraph => handleBilingualTranslation(paragraph, false)))

    expect(quote.querySelector(`:scope > .${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
    paragraphs.forEach((paragraph, index) => {
      const translation = paragraph.querySelector<HTMLElement>(`:scope > .${BILINGUAL_CONTENT_CLASS}`)
      expect(translation?.textContent).toContain(translations[index])
      paragraph.setAttribute(TRANSLATED_ATTR, 'true')
    })

    const rescannedTargets = resolveAutoTranslateTarget('smart').nodes
    expect(rescannedTargets).not.toContain(quote)
  })

  it.each([
    '<span style="display:none">Private hidden message</span>',
    '<span style="visibility:hidden">Private hidden message</span>',
    '<span role="menuitem">Private hidden message</span>',
    '<span class="sr-only">Private hidden message</span>',
    '<span role="complementary">Private hidden message</span>',
    '<span role="contentinfo">Private hidden message</span>',
    '<span role="NAVIGATION">Private hidden message</span>',
    '<span data-fr-translated="true">Private hidden message</span>',
    '<svg><foreignObject><span role="menuitem">Private hidden message</span></foreignObject></svg>',
    '<svg><g style="display:none"><text>Private hidden message</text></g></svg>',
    '<span><div role="navigation">Private hidden message</div></span>',
    '<span><span style="display:none">Private hidden message</span></span>'
  ])('does not aggregate unsafe descendants into an inline-code list target: %s', async unsafe => {
    document.body.innerHTML = `<main><article><h1>Interactive examples</h1>
      <p>This article explains the behavior of selectors through detailed examples and ordinary reading content.</p>
      <ul><li><div id="unsafe-copy">Sets the <code>value</code> parameter ${unsafe}</div></li></ul>
    </article></main>`
    const result = resolveAutoTranslateTarget('smart')
    const copy = document.querySelector('#unsafe-copy')!
    expect(result.nodes).not.toContain(copy)
    vi.mocked(translateText).mockImplementation(async origin => origin.replace('Sets the', '设置'))
    for (const node of result.nodes) await handleBilingualTranslation(node as HTMLElement, false)
    expect(vi.mocked(translateText).mock.calls.map(args => args[0]).join(' ')).not.toContain('Private hidden message')
    expect(Array.from(document.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}`)).map(node => node.textContent).join(' ')).not.toContain('Private hidden message')
    const dynamic = document.createElement('ul')
    dynamic.innerHTML = `<li><div id="dynamic-unsafe-copy">Sets the <code>value</code> parameter ${unsafe}</div></li>`
    document.querySelector('article')!.append(dynamic)
    const dynamicNodes = collectDynamicTranslationNodes(dynamic, result.contentRoot, 'smart', { siteCompatMode: 'smart', scanContext: createScanContext() })
    expect(dynamicNodes).not.toContain(dynamic.querySelector('#dynamic-unsafe-copy'))
    expect(dynamicNodes.map(node => getTranslatableTextWithProtectedInline(node).text).join(' ')).not.toContain('Private hidden message')
  })

  it.each([
    '<span style="display:none">Private hidden message</span>',
    '<span class="sr-only">Private hidden message</span>',
    '<span role="menuitem">Private hidden message</span>',
    '<button>Private hidden message</button>',
    '<ul><li>Separate list entry</li></ul>',
    '<table><tbody><tr><td>Separate inner cell</td></tr></tbody></table>'
  ])('does not aggregate unsafe or block descendants into an inline-code table cell: %s', extra => {
    document.body.innerHTML = `<main><article><h1>Parameter reference</h1>
      <p>This article explains the behavior of parameters through detailed examples and ordinary reading content.</p>
      <table><tbody><tr><td id="mixed-cell">Sets the <code>value</code> parameter ${extra}</td></tr></tbody></table>
    </article></main>`
    expect(resolveAutoTranslateTarget('smart').nodes).not.toContain(document.querySelector('#mixed-cell'))
  })

  it('translates a table cell with inline code once, preserves the code, and stays inside the cell', async () => {
    document.body.innerHTML = `<main><article><h1>Parameter reference</h1>
      <p>This article explains the behavior of parameters through detailed examples and ordinary reading content.</p>
      <table><tbody><tr><td><code>limit</code></td><td id="mixed-cell">Sets the <code>value</code> parameter</td></tr></tbody></table>
    </article></main>`
    const cell = document.querySelector<HTMLElement>('#mixed-cell')!
    const row = cell.parentElement!
    expect(resolveAutoTranslateTarget('smart').nodes).toContain(cell)
    vi.mocked(translateText).mockImplementation(async origin => origin.replace('Sets the', '设置').replace('parameter', '参数'))
    await handleBilingualTranslation(cell, false)
    const translation = cell.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)!
    expect(translation.textContent).toContain('设置')
    expect(translation.querySelector('code')?.textContent).toBe('value')
    expect(row.children).toHaveLength(2)
  })

  it('keeps a visible inline dialog as its own layer instead of merging it into the surrounding list text', () => {
    document.body.innerHTML = `<main><article><h1>Interactive examples</h1>
      <p>This article explains the behavior of selectors through detailed examples and ordinary reading content.</p>
      <ul><li><div id="layered-copy">Sets the <code>value</code> parameter <span role="dialog" id="layer">Popover explanation text</span></div></li></ul>
    </article></main>`
    const nodes = resolveAutoTranslateTarget('smart').nodes
    expect(nodes).not.toContain(document.querySelector('#layered-copy'))
    expect(nodes.filter(node => node.textContent?.includes('Sets the')).map(node => node.textContent).join(' ')).not.toContain('Popover explanation text')
  })

  it('keeps ordinary inline SVG graphics in a list explanation without relaxing protected descendants', async () => {
    document.body.innerHTML = `<main><article><h1>Interactive examples</h1>
      <p>This article explains the behavior of selectors through detailed examples and ordinary reading content.</p>
      <ul><li><div id="svg-copy">Sets the <code>value</code> parameter <svg viewBox="0 0 10 10"><g><path d="M0 0L10 10"></path></g></svg></div></li></ul>
    </article></main>`
    const result = resolveAutoTranslateTarget('smart')
    const copy = document.querySelector<HTMLElement>('#svg-copy')!, icon = copy.querySelector('svg')!
    expect(result.nodes).toContain(copy)
    vi.mocked(translateText).mockImplementation(async origin => origin.replace('Sets the', '设置'))
    await handleBilingualTranslation(copy, false)
    expect(copy.querySelector('svg')).toBe(icon)
    expect(copy.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)?.textContent).toContain('value')
    const dynamic = document.createElement('ul')
    dynamic.innerHTML = '<li><div id="dynamic-svg-copy">Sets the <code>value</code> parameter <svg><path d="M0 0L1 1"></path></svg></div></li>'
    document.querySelector('article')!.append(dynamic)
    expect(collectDynamicTranslationNodes(dynamic, result.contentRoot, 'smart', { siteCompatMode: 'smart', scanContext: createScanContext() })).toContain(dynamic.querySelector('#dynamic-svg-copy'))
  })

  it('translates short list prose as one target while preserving its inline code', async () => {
    document.body.innerHTML = `<main><article>
      <h1>Interactive examples</h1>
      <p>This article explains the behavior of selectors through detailed examples and ordinary reading content.</p>
      <ul><li><span aria-hidden="true">→</span><div id="list-copy">Sets the <code id="original-category">category</code> data attribute to <code>"sci-fi"</code>, and</div></li></ul>
    </article></main>`
    const copy = document.querySelector<HTMLElement>('#list-copy')!
    const sourceCode = copy.querySelector('code')!
    expect(resolveAutoTranslateTarget('smart').nodes).toContain(copy)
    expect(getTranslatableTextWithProtectedInline(copy).protectedInlines).toHaveLength(2)
    vi.mocked(translateText).mockImplementation(async origin => origin.replace('Sets the ', '设置 ').replace(' data attribute to ', ' 属性为 '))
    await handleBilingualTranslation(copy, false)
    const translated = copy.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)!
    expect(translated.textContent).toContain('设置')
    expect(Array.from(translated.querySelectorAll('code')).map(code => code.textContent)).toEqual(['category', '"sci-fi"'])
    expect(translated.querySelector('#original-category')).toBeNull()
    expect(copy.querySelector('code')).toBe(sourceCode)
    expect(sourceCode.textContent).toBe('category')
  })

  it('applies editor and metadata purpose checks to dynamic blocks without dropping inline-code prose', () => {
    document.body.innerHTML = `<main><article>
      <h1>Interactive examples</h1>
      <p>This article explains the behavior of selectors through detailed examples and ordinary reading content.</p>
    </article></main>`
    const initial = resolveAutoTranslateTarget('smart')
    const inserted = document.createElement('div')
    inserted.innerHTML = `<div><header><p id="new-editor-label">Code Playground</p><button>Format code</button><button>Reset code</button></header><div><pre>const value = 1;</pre><textarea>const value = 1;</textarea></div></div>
      <div><h3 id="new-updated-label">Last updated on</h3><p id="new-updated-value">September 9th, 2024</p></div>
      <ul><li><div id="new-list-copy">Sets the <code>category</code> data attribute to <code>"sci-fi"</code>, and</div></li></ul>`
    document.querySelector('article')!.append(inserted)
    const nodes = collectDynamicTranslationNodes(inserted, initial.contentRoot, 'smart', {
      siteCompatMode: 'smart', scanContext: createScanContext()
    })
    expect(nodes).toContain(inserted.querySelector('#new-list-copy'))
    for (const id of ['new-editor-label', 'new-updated-label', 'new-updated-value']) {
      expect(nodes.some(node => node.contains(inserted.querySelector('#' + id)))).toBe(false)
    }
  })

  it('translates Maxwell Forbes sidenotes separately without merging them into paragraph text', async () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://maxwellforbes.com/posts/dont-try-to-reform-science/'),
      configurable: true
    })
    document.body.innerHTML = `
      <main>
        <article>
          <h1>Don't Try to Reform Science</h1>
          <p id="science-paragraph">Science 2 is a social practice because it must be.<sup class="footnote-ref"><a href="#fn2" id="fnref2">02</a></sup><span id="generated-sidenote" style="display:block"><span aria-hidden="true">02</span><span id="sidenote-copy">I am not a historian, please excuse these brazenly basic examples.</span></span></p>
          <p>Because Science 2 is a social activity, most of what happens is communication between humans.</p>
          <section class="footnotes" style="display:none">
            <ol><li id="fn2" class="footnote-item"><p>I am not a historian, please excuse these brazenly basic examples. <a class="footnote-backref" href="#fnref2">↩︎</a></p></li></ol>
          </section>
        </article>
      </main>
    `

    const paragraph = document.querySelector<HTMLElement>('#science-paragraph')!
    const sidenoteCopy = document.querySelector<HTMLElement>('#sidenote-copy')!
    const target = resolveAutoTranslateTarget('smart')
    const fullTarget = resolveAutoTranslateTarget('full')
    const protectedOrigin = getTranslatableTextWithProtectedInline(paragraph)

    expect(target.nodes).toEqual(expect.arrayContaining([paragraph, sidenoteCopy]))
    expect(fullTarget.nodes).toEqual(expect.arrayContaining([paragraph, sidenoteCopy]))
    expect(getTranslatableText(paragraph)).toBe('Science 2 is a social practice because it must be.02')
    expect(protectedOrigin.text).not.toContain('I am not a historian')
    expect(protectedOrigin.text).not.toContain('02')
    expect(protectedOrigin.protectedInlines).toHaveLength(1)

    vi.mocked(translateText).mockImplementation(async origin => {
      if (origin.includes('I am not a historian')) return '我不是历史学家，请原谅这些大胆的基本例子。'
      return origin.replace('Science 2 is a social practice because it must be.', '科学2是一种社会实践，因为它必须如此。')
    })

    await handleBilingualTranslation(sidenoteCopy, false)
    await handleBilingualTranslation(paragraph, false)

    const paragraphTranslation = paragraph.querySelector<HTMLElement>(`:scope > .${BILINGUAL_CONTENT_CLASS}`)!
    const sidenoteTranslation = sidenoteCopy.querySelector<HTMLElement>(`:scope > .${BILINGUAL_CONTENT_CLASS}`)!
    expect(paragraphTranslation.textContent).toContain('科学2是一种社会实践')
    expect(paragraphTranslation.textContent).not.toContain('我不是历史学家')
    expect(paragraphTranslation.querySelector('a[href="#fn2"]')?.textContent).toBe('02')
    expect(paragraphTranslation.querySelector('[id="fnref2"]')).toBeNull()
    expect(sidenoteTranslation.textContent).toContain('我不是历史学家')
  })

  it('keeps narrow Maxwell Forbes footnotes at the original endnote location', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://maxwellforbes.com/posts/dont-try-to-reform-science/'),
      configurable: true
    })
    document.body.innerHTML = `
      <main>
        <article>
          <h1>Don't Try to Reform Science</h1>
          <p id="science-paragraph">Science 2 is a social practice because it must be.<sup class="footnote-ref"><a href="#fn2">02</a></sup><span style="display:none"><span>02</span><span id="hidden-sidenote-copy">I am not a historian, please excuse these brazenly basic examples.</span></span></p>
          <p>Because Science 2 is a social activity, most of what happens is communication between humans.</p>
          <section class="footnotes">
            <ol><li id="fn2" class="footnote-item"><p id="visible-footnote-copy">I am not a historian, please excuse these brazenly basic examples. <a class="footnote-backref" href="#fnref2">↩︎</a></p></li></ol>
          </section>
        </article>
      </main>
    `

    const paragraph = document.querySelector<HTMLElement>('#science-paragraph')!
    const ids = resolveAutoTranslateTarget('smart').nodes.map(node => node.id)

    expect(getTranslatableText(paragraph)).toBe('Science 2 is a social practice because it must be.02')
    expect(ids).toContain('visible-footnote-copy')
    expect(ids).not.toContain('hidden-sidenote-copy')
  })

  it('does not exclude unrelated inline content after a Maxwell Forbes footnote marker', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://maxwellforbes.com/posts/dont-try-to-reform-science/'),
      configurable: true
    })
    document.body.innerHTML = `
      <p id="paragraph">Readable article text.<sup class="footnote-ref"><a href="#fn2">02</a></sup><span>Different inline explanation.</span></p>
      <section class="footnotes"><ol><li id="fn2" class="footnote-item"><p>Actual referenced footnote.</p></li></ol></section>
    `

    expect(getTranslatableText(document.querySelector('#paragraph')!))
      .toBe('Readable article text.02Different inline explanation.')
  })

  it.each([
    ['@reader', true],
    ['u/reader', true],
    ['1,234', true],
    ['@reader Follow the story and share your thoughts.', false],
    ['u/reader explained how this works in the discussion.', false]
  ] as const)('distinguishes standalone identifiers from sentences (%s)', (text, expected) => {
    expect(isNumericContent(text)).toBe(expected)
  })

  it.each(['x', 'threads'])('preserves social entities and translated links despite legacy plain caches (%s)', async site => {
    const url = new URL(site === 'x' ? 'https://x.com/author/status/123' : 'https://www.threads.com/@author/post/123')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    Object.defineProperty(document, 'location', { value: url, configurable: true })
    const text = 'Read <a href="https://example.com/story">the story</a> from <a href="/reader">@reader</a> <a href="/hashtag/cat">#cat</a> <a href="https://example.com/">example.com/…</a>.'
    document.body.innerHTML = site === 'x'
      ? `<article><div data-testid="tweetText" id="source">${text}</div></article>`
      : `<div data-pressable-container="true"><div lang="en"><div><span dir="auto"><span id="source">${text}</span></span></div></div></div>`
    const source = document.querySelector<HTMLElement>('#source')!
    const originalHTML = source.innerHTML
    const originalLinks = Array.from(source.querySelectorAll('a'))
    const cached = vi.spyOn(cache, 'localGet').mockReturnValue('旧的纯文本译文，不包含链接')
    vi.mocked(translateText).mockImplementation(origin => Promise.resolve(origin
      .replace(/ (__ONLY_TRANSLATE_SLOT_\d+__|⟦\d+⟧) /g, '$1')
      .replace('Read ', '阅读').replace('the story', '这篇报道').replace(' from ', '来自')
    ))
    try {
      await handleBilingualTranslation(source, false)
      const translation = source.querySelector(`.${BILINGUAL_TEXT_CLASS}`)!
      expect(translation).not.toBeNull()
      expect(Array.from(translation.querySelectorAll('a')).map(a => a.textContent)).toEqual(['这篇报道', '@reader', '#cat', 'example.com/…'])
      expect(cached).not.toHaveBeenCalled()
      expect(originalLinks.every(link => link.isConnected)).toBe(true)
      restoreOriginalContent()
      expect(source.innerHTML).toBe(originalHTML)

      await handleSingleTranslation(source, false)
      expect(Array.from(source.querySelectorAll('a'))).toEqual(originalLinks)
      expect(originalLinks.map(a => a.textContent)).toEqual(['这篇报道', '@reader', '#cat', 'example.com/…'])
    } finally {
      cached.mockRestore()
      restoreOriginalContent()
    }
    expect(source.innerHTML).toBe(originalHTML)
  })

  it('keeps the existing Full Page rendering and translates link labels without smart entity protection', async () => {
    const url = new URL('https://x.com/author/status/123')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    Object.defineProperty(document, 'location', { value: url, configurable: true })
    document.body.innerHTML = '<article><div data-testid="tweetText" id="source">Read <a href="/reader">@reader</a> and <a href="/hashtag/cat">#cat</a>.</div></article>'
    const source = document.querySelector<HTMLElement>('#source')!
    mockConfig.translationScope = 'full'
    vi.mocked(translateText).mockImplementation(origin => Promise.resolve(origin.replace('@reader', '@读者').replace('#cat', '#猫')))
    try {
      await handleBilingualTranslation(source, false)
      expect(source.querySelector(`.${BILINGUAL_TEXT_CLASS}`)?.querySelector('a')).toBeNull()
      expect(source.querySelector(`.${BILINGUAL_TEXT_CLASS}`)?.textContent).toContain('@读者')
      restoreOriginalContent()
      await handleSingleTranslation(source, false)
      expect(source.querySelector('a')?.textContent?.trim()).toBe('@读者')
    } finally {
      restoreOriginalContent()
    }
  })

  it('retries malformed smart link output once and leaves the original intact on failure', async () => {
    const url = new URL('https://x.com/author/status/123')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    Object.defineProperty(document, 'location', { value: url, configurable: true })
    document.body.innerHTML = '<article><div data-testid="tweetText" id="source">Read this post from <a href="/reader">@reader</a>.</div></article>'
    const source = document.querySelector<HTMLElement>('#source')!
    const originalHTML = source.innerHTML
    vi.mocked(translateText).mockResolvedValue('缺失所有结构标记的响应')
    await handleBilingualTranslation(source, false)
    expect(translateText).toHaveBeenCalledTimes(2)
    expect(vi.mocked(translateText).mock.calls.every(call => call[0].includes('⟦'))).toBe(true)
    expect(vi.mocked(translateText).mock.calls[1][2]?.useCache).toBe(false)
    expect(mockInsertFailedTip).toHaveBeenCalledTimes(1)
    expect(source.innerHTML).toBe(originalHTML)
    expect(source.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
  })

  it('discards a pending smart link translation when the website replaces the link destination', async () => {
    const url = new URL('https://x.com/author/status/123')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    Object.defineProperty(document, 'location', { value: url, configurable: true })
    document.body.innerHTML = '<article><div data-testid="tweetText" id="source">Read this post from <a href="/reader">@reader</a>.</div></article>'
    const source = document.querySelector<HTMLElement>('#source')!
    let complete!: (value: string) => void
    vi.mocked(translateText).mockImplementation(() => new Promise(resolve => { complete = resolve }))
    const request = handleBilingualTranslation(source, false)
    const origin = vi.mocked(translateText).mock.calls[0][0]
    source.querySelector('a')!.setAttribute('href', '/different-reader')
    complete(origin.replace('Read this post from ', '阅读这篇帖子，来自'))
    await request
    expect(source.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
    expect(source.querySelector('a')?.getAttribute('href')).toBe('/different-reader')
  })

  it.each(['smart', 'full'])('translates X bodies, late replies and reused posts without touching authors or controls (%s)', async scope => {
    vi.useFakeTimers()
    class ImmediateIntersectionObserver {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      unobserve() {}
      disconnect() {}
      takeRecords() { return [] }
    }
    class CapturingMutationObserver {
      static instances: CapturingMutationObserver[] = []
      readonly observedTargets: Node[] = []
      readonly options: MutationObserverInit[] = []
      constructor(readonly callback: MutationCallback) {
        CapturingMutationObserver.instances.push(this)
      }
      observe(target: Node, options: MutationObserverInit) { this.observedTargets.push(target); this.options.push(options) }
      disconnect() {}
      takeRecords() { return [] }
    }
    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', CapturingMutationObserver)
    const url = new URL('https://x.com/BranitezSports/status/2113847887033667664')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    Object.defineProperty(document, 'location', { value: url, configurable: true })
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/x-public-posts.html', 'utf8')
    // Toolbar scope overrides the saved preference for this translation session.
    mockConfig.translationScope = scope === 'smart' ? 'full' : 'smart'
    vi.mocked(translateText).mockImplementation(origin => Promise.resolve(
      origin.split(/(__ONLY_TRANSLATE_(?:SLOT_\d+|INLINE_\d+_[a-z0-9]+)__|⟦\d+⟧)/g).map(part =>
        (part.startsWith('__ONLY_TRANSLATE_') || /^⟦\d+⟧$/.test(part)) ? part : part.trim() ? part.includes('X-EXPANDED') ? '展开后的帖子全文' : '帖子正文译文' : part
      ).join('')
    ))
    const source = document.querySelector<HTMLElement>('#post-text')!
    const author = document.querySelector('#author')!
    const nativeButton = document.querySelector('#native-translate')!
    const links = Array.from(source.querySelectorAll('a'))

    try {
      autoTranslateEnglishPage(scope)
      await vi.runAllTimersAsync()
      expect(translateText).toHaveBeenCalledTimes(3)
      expect(source.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}`)).toHaveLength(1)
      expect(source.querySelectorAll(`.${BILINGUAL_TEXT_CLASS} a`)).toHaveLength(scope === 'smart' ? 2 : 0)
      expect(document.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}`)).toHaveLength(3)
      expect(document.querySelector('#author')).toBe(author)
      expect(document.querySelector('#native-translate')).toBe(nativeButton)
      expect(links.every(link => link.isConnected && source.contains(link))).toBe(true)
      expect(vi.mocked(translateText).mock.calls.map(call => call[0]).join(' '))
        .not.toMatch(/Brandon Benitez|Tammy Loeschner|Translate post|Cookie Policy|Only some accounts|10.2K Views/)

      const observer = CapturingMutationObserver.instances.find(instance => instance.observedTargets.includes(document.body))!
      expect(observer.options[0].attributeFilter?.includes('href')).toBe(scope === 'smart')
      const notify = (records: Partial<MutationRecord>[]) => observer.callback(records as MutationRecord[], observer as unknown as MutationObserver)
      const textNode = source.querySelectorAll('span')[1].firstChild!
      textNode.textContent = ' X-EXPANDED: This same post body now contains its complete text after expansion.'
      notify([{ type: 'characterData', target: textNode }])
      await vi.runAllTimersAsync()
      expect(source.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}`)).toHaveLength(1)
      expect(source.querySelector(`.${BILINGUAL_TEXT_CLASS}`)?.textContent).toContain('展开后的帖子全文')

      const mention = source.querySelector<HTMLAnchorElement>('#mention')!
      mention.href = 'https://x.com/updated-destination'
      notify([{ type: 'attributes', target: mention, attributeName: 'href' }])
      await vi.runAllTimersAsync()
      const callsAfterLinkUpdate = scope === 'smart' ? 5 : 4
      expect(translateText).toHaveBeenCalledTimes(callsAfterLinkUpdate)
      if (scope === 'smart') {
        expect(source.querySelector<HTMLAnchorElement>(`.${BILINGUAL_TEXT_CLASS} a:last-child`)?.href).toBe(mention.href)
        expect(source.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}`)).toHaveLength(1)
      }

      const reply = document.createElement('article')
      reply.innerHTML = '<a href="/late"><div id="late-author" lang="ja">遅れて登場した作者</div></a><div id="late-text" dir="auto" class="text-body whitespace-pre-wrap"><span>A reply arrives after the initial translation pass.</span><a href="/late">@late</a></div><button>Like</button>'
      document.body.appendChild(reply)
      notify([{ type: 'childList', target: document.body, addedNodes: [reply] as unknown as NodeList, removedNodes: [] as unknown as NodeList }])
      await vi.runAllTimersAsync()
      expect(reply.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}`)).toHaveLength(1)
      if (scope === 'smart') expect(reply.querySelector(`.${BILINGUAL_TEXT_CLASS} a`)?.textContent).toBe('@late')
      expect(reply.querySelector('#late-author')?.textContent).toBe('遅れて登場した作者')
      expect(translateText).toHaveBeenCalledTimes(callsAfterLinkUpdate + 1)

      notify([{ type: 'childList', target: source, addedNodes: [source.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)!] as unknown as NodeList, removedNodes: [] as unknown as NodeList }])
      await vi.runAllTimersAsync()
      expect(translateText).toHaveBeenCalledTimes(callsAfterLinkUpdate + 1)
    } finally {
      restoreOriginalContent()
      vi.unstubAllGlobals()
      vi.useRealTimers()
    }
    expect(source.textContent).toContain('X-EXPANDED')
    expect(links.every(link => link.isConnected && source.contains(link))).toBe(true)
    expect(document.querySelector('#author')).toBe(author)
    expect(document.querySelector('#native-translate')).toBe(nativeButton)
    expect(document.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
  })

  it.each(['smart', 'full'])('does not translate unrelated Threads content when no post body is found (%s)', scope => {
    Object.defineProperty(window, 'location', { value: new URL('https://www.threads.com/'), configurable: true })
    document.body.innerHTML = '<article><p id="fallback-copy">This readable paragraph represents content outside the recognized Threads post layout.</p></article>'

    expect(resolveAutoTranslateTarget(scope).nodes).toEqual([])
  })

  it('collects new Threads cards and paragraph fragments outside the initial content root', () => {
    const url = new URL('https://www.threads.com/')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/threads-feed.html', 'utf8')
    const initial = resolveAutoTranslateTarget('smart')
    const firstCard = document.querySelector('#post')!
    const nextCard = document.createElement('div')
    nextCard.setAttribute('data-pressable-container', 'true')
    nextCard.innerHTML = `
      <a href="/@next"><span translate="no">next_author</span></a>
      <div class="x1a6qonq"><div><span dir="auto"><span id="new-post-text">A new post appears after scrolling through the feed.</span></span></div></div>
      <div role="button">Reply</div>
    `
    document.body.appendChild(nextCard)
    const text = document.querySelector('#new-post-text')!
    const options = initial.grabOptions

    expect(collectDynamicTranslationNodes(nextCard, firstCard, 'smart', options)).toEqual([text])
    expect(collectDynamicTranslationNodes(text, firstCard, 'smart', options)).toEqual([text])
    text.setAttribute(TRANSLATED_ATTR, 'true')
    expect(collectDynamicTranslationNodes(nextCard, firstCard, 'smart', options)).toEqual([])
  })

  it('inserts and restores Threads translations without rebuilding native controls or inline links', async () => {
    const url = new URL('https://www.threads.com/@example/post/sample')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    Object.defineProperty(document, 'location', { value: url, configurable: true })
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/threads-feed.html', 'utf8')
    const source = document.querySelector<HTMLElement>('#first-paragraph')!
    source.innerHTML = 'Read <a href="https://example.com/">the original story</a> while exploring the city.'
    const link = source.querySelector('a')!
    const nativeButton = document.querySelector('#native-translate')!
    const counter = document.querySelector('#thread-counter')!
    const originalText = source.textContent
    vi.mocked(translateText).mockImplementation(origin => Promise.resolve(origin
      .replace(/ (__ONLY_TRANSLATE_SLOT_\d+__|⟦\d+⟧) /g, '$1')
      .replace('Read ', '在城市漫步时阅读')
      .replace('the original story', '原文')
      .replace(' while exploring the city.', '。')
    ))

    await handleBilingualTranslation(source, false)

    const insertion = source.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)!
    expect(insertion.querySelector('br')).not.toBeNull()
    expect(insertion.querySelector(`.${BILINGUAL_TEXT_CLASS}`)?.textContent).toBe('在城市漫步时阅读原文。')
    expect(vi.mocked(translateText).mock.calls[0]?.[0]).not.toMatch(/Translate|Like|example_author/)
    expect(document.querySelector('#native-translate')).toBe(nativeButton)
    expect(document.querySelector('#thread-counter')).toBe(counter)

    restoreOriginalContent()
    expect(source.textContent).toBe(originalText)
    expect(source.querySelector('a')).toBe(link)
    expect(document.querySelector('#native-translate')).toBe(nativeButton)
    expect(document.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
  })

  it('translates newly mounted Threads replies and refreshes expanded or reused source spans once', async () => {
    vi.useFakeTimers()
    class ImmediateIntersectionObserver {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      unobserve() {}
      disconnect() {}
      takeRecords() { return [] }
    }
    class CapturingMutationObserver {
      static instances: CapturingMutationObserver[] = []
      readonly observedTargets: Node[] = []
      constructor(readonly callback: MutationCallback) {
        CapturingMutationObserver.instances.push(this)
      }
      observe(target: Node) { this.observedTargets.push(target) }
      disconnect() {}
      takeRecords() { return [] }
    }
    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', CapturingMutationObserver)
    const url = new URL('https://www.threads.com/')
    Object.defineProperty(window, 'location', { value: url, configurable: true })
    Object.defineProperty(document, 'location', { value: url, configurable: true })
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/threads-feed.html', 'utf8')
    document.querySelector('#first-paragraph')!.insertAdjacentHTML('beforeend', ' <a href="/@reader">@reader</a>')
    vi.mocked(translateText).mockImplementation(origin => Promise.resolve(
      origin.split(/(⟦\d+⟧)/g).map(part => /^⟦\d+⟧$/.test(part) ? part : part.trim() ? part.includes('THREADS-EXPANDED') ? '展开后全文译文' : 'Threads 正文译文' : part).join('')
    ))

    try {
      autoTranslateEnglishPage('smart')
      await vi.runAllTimersAsync()
      expect(translateText).toHaveBeenCalledTimes(3)
      const bodyObserver = CapturingMutationObserver.instances.find(observer => observer.observedTargets.includes(document.body))!
      const notify = (records: Partial<MutationRecord>[]) => bodyObserver.callback(records as MutationRecord[], bodyObserver as unknown as MutationObserver)
      const source = document.querySelector<HTMLElement>('#first-paragraph')!
      const textNode = source.firstChild!
      // React can update the same source text node after expansion or card reuse.
      textNode.textContent = 'THREADS-EXPANDED: The complete source replaces the previous preview in this same paragraph.'
      notify([{ type: 'characterData', target: textNode }])
      await vi.runAllTimersAsync()
      expect(source.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}`)).toHaveLength(1)
      expect(source.querySelector(`.${BILINGUAL_TEXT_CLASS}`)?.textContent).toContain('展开后全文译文')
      expect(source.querySelector(`.${BILINGUAL_TEXT_CLASS} a`)?.textContent).toBe('@reader')
      expect(translateText).toHaveBeenCalledTimes(4)

      const reply = document.querySelector('#reply')!.cloneNode(true) as HTMLElement
      reply.id = 'late-reply'
      const replyBody = reply.querySelector('[lang]')!
      replyBody.removeAttribute('lang')
      replyBody.classList.add('x1a6qonq')
      const replySource = reply.querySelector<HTMLElement>('#reply-text')!
      replySource.id = 'late-reply-text'
      replySource.removeAttribute(TRANSLATED_ATTR)
      replySource.removeAttribute(TRANSLATED_ID_ATTR)
      replySource.className = ''
      replySource.textContent = 'THREADS-NEW: A reply is loaded after the first translation pass.'
      replySource.insertAdjacentHTML('beforeend', ' <a href="/@late">@late</a>')
      document.body.appendChild(reply)
      notify([{ type: 'childList', target: document.body, addedNodes: [reply] as unknown as NodeList, removedNodes: [] as unknown as NodeList }])
      await vi.runAllTimersAsync()
      expect(replySource.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}`)).toHaveLength(1)
      expect(replySource.querySelector(`.${BILINGUAL_TEXT_CLASS} a`)?.textContent).toBe('@late')
      expect(translateText).toHaveBeenCalledTimes(5)

      notify([{ type: 'attributes', target: reply, attributeName: 'class' }])
      notify([{ type: 'childList', target: source, addedNodes: [source.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)!] as unknown as NodeList, removedNodes: [] as unknown as NodeList }])
      await vi.runAllTimersAsync()
      expect(translateText).toHaveBeenCalledTimes(5)
      expect(document.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}`)).toHaveLength(4)
    } finally {
      restoreOriginalContent()
      vi.unstubAllGlobals()
      vi.useRealTimers()
    }
    expect(document.querySelector('#first-paragraph')?.textContent).toContain('THREADS-EXPANDED')
    expect(document.querySelector('#native-translate')?.textContent).toBe('Translate')
    expect(document.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
  })

  it('keeps Reddit multimedia text leaves when player markup exceeds the target size limit', () => {
    const redditUrl = new URL('https://www.reddit.com/r/PinoyProgrammer/comments/1u4tuvb/multimedia-post/')
    Object.defineProperty(window, 'location', {
      value: redditUrl,
      configurable: true
    })
    Object.defineProperty(document, 'location', {
      value: redditUrl,
      configurable: true
    })
    document.body.innerHTML = `
      <main>
        <shreddit-post view-context="CommentsPage" post-type="multi_media">
          <h1 id="post-title" slot="title">I'M BEGINNING TO BELIEVE</h1>
          <shreddit-post-text-body id="post-body-host" slot="text-body">
            <div slot="text-body" data-post-click-location="text-body">
              <div property="schema:articleBody">
                <p id="post-first">I have been learning C++ by building a small terminal game.</p>
                <p id="post-second">I now understand more about memory management.</p>
                <figure id="video-player">
                  <p id="video-error">This video could not be loaded.</p>
                  <video></video>
                </figure>
              </div>
            </div>
          </shreddit-post-text-body>
        </shreddit-post>
      </main>
    `

    document.querySelector('#video-player')?.setAttribute('data-player-state', 'x'.repeat(5000))

    const target = resolveAutoTranslateTarget('smart')
    const ids = target.nodes.map(node => node.id).filter(Boolean)

    expect(document.querySelector('#post-body-host')?.outerHTML.length).toBeGreaterThan(4096)
    expect(ids).toEqual(expect.arrayContaining(['post-title', 'post-first', 'post-second']))
    expect(ids).not.toContain('post-body-host')
    expect(ids).not.toContain('video-player')
    expect(ids).not.toContain('video-error')
  })

  it('rescans a Reddit comments-page post after hydration replaces the original host', () => {
    const redditUrl = new URL('https://www.reddit.com/r/PinoyProgrammer/comments/1u4tuvb/multimedia-post/')
    Object.defineProperty(window, 'location', {
      value: redditUrl,
      configurable: true
    })
    Object.defineProperty(document, 'location', {
      value: redditUrl,
      configurable: true
    })
    document.body.innerHTML = `
      <shreddit-post id="old-post" view-context="CommentsPage">
        <h1 slot="title">Loading post</h1>
      </shreddit-post>
    `

    const oldContentRoot = document.querySelector('#old-post') as Element
    const replacement = document.createElement('shreddit-post')
    replacement.id = 'hydrated-post'
    replacement.setAttribute('view-context', 'CommentsPage')
    replacement.setAttribute('post-type', 'multi_media')
    replacement.innerHTML = `
      <h1 id="hydrated-title" slot="title">I'M BEGINNING TO BELIEVE</h1>
      <shreddit-post-text-body id="hydrated-body-host" slot="text-body">
        <div slot="text-body" data-post-click-location="text-body">
          <div property="schema:articleBody">
            <p id="hydrated-first">I have been learning C++ by building a small terminal game.</p>
            <p id="hydrated-second">I now understand more about memory management.</p>
            <figure id="hydrated-player"><video></video></figure>
          </div>
        </div>
      </shreddit-post-text-body>
    `
    oldContentRoot.replaceWith(replacement)

    const grabOptions = {
      siteCompatMode: 'smart' as const,
      scanContext: createScanContext()
    }
    const scanRoot = getDynamicTranslationScanRoot(
      replacement,
      oldContentRoot,
      'smart',
      grabOptions
    )
    const nodes = collectDynamicTranslationNodes(
      replacement,
      oldContentRoot,
      'smart',
      grabOptions
    )
    const ids = nodes.map(node => node.id).filter(Boolean)

    expect(scanRoot).toBe(replacement)
    expect(ids).toEqual(expect.arrayContaining(['hydrated-title', 'hydrated-first', 'hydrated-second']))
    expect(ids).not.toContain('hydrated-body-host')
    expect(ids).not.toContain('hydrated-player')
  })

  it('projects bilingual Reddit post text through its named shadow slot', async () => {
    const redditUrl = new URL('https://www.reddit.com/r/PinoyProgrammer/comments/1s950b7/claude-pro/')
    Object.defineProperty(window, 'location', {
      value: redditUrl,
      configurable: true
    })
    Object.defineProperty(document, 'location', {
      value: redditUrl,
      configurable: true
    })
    vi.mocked(translateText).mockResolvedValue('Reddit 帖子正文译文。')
    document.body.innerHTML = `
      <shreddit-post-text-body id="post-body" slot="text-body">
        <div slot="text-body" data-post-click-location="text-body">
          <div id="post-body-content">
            <p>Developers are comparing the model capability and usage limits before choosing one plan.</p>
          </div>
        </div>
      </shreddit-post-text-body>
    `

    const postBody = document.querySelector('#post-body') as HTMLElement
    const shadowRoot = postBody.attachShadow({ mode: 'open' })
    shadowRoot.innerHTML = '<slot name="text-body"></slot>'

    await handleBilingualTranslation(postBody, false)

    const insertion = postBody.querySelector<HTMLElement>(`:scope > .${BILINGUAL_CONTENT_CLASS}`)
    const textBodySlot = shadowRoot.querySelector('slot') as HTMLSlotElement
    expect(insertion?.getAttribute('slot')).toBe('text-body')
    expect(insertion?.querySelector(`.${BILINGUAL_TEXT_CLASS}`)?.textContent).toBe('Reddit 帖子正文译文。')
    expect(textBodySlot.assignedElements()).toContain(insertion)
  })

  it('inserts and restores bilingual text for a generic linked semantic title and its comment', async () => {
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/semantic-discussion-short.html', 'utf8')
    invalidateContentFilterCache(document.body)
    invalidateContentFilterCache(document.documentElement)
    vi.mocked(translateText).mockImplementation(async text => text.includes('Why understanding') ? '为什么理解现有代码很重要' : '理解已有系统需要仔细研究它的行为。')
    const title = document.querySelector<HTMLElement>('#unit-one')!
    const paragraph = document.querySelector<HTMLElement>('#unit-two')!
    const originalLink = title.querySelector('a')!
    const originalLinkHtml = originalLink.outerHTML
    const originalText = originalLink.firstChild
    const targets = resolveAutoTranslateTarget('smart').nodes
      .filter((node): node is HTMLElement => node instanceof HTMLElement)

    try {
      await Promise.all(targets.map(node => handleBilingualTranslation(node, false)))

      expect(translateText).toHaveBeenCalledTimes(2)
      expect(title.querySelector(`.${BILINGUAL_TEXT_CLASS}`)?.textContent).toBe('为什么理解现有代码很重要')
      expect(paragraph.querySelector(`.${BILINGUAL_TEXT_CLASS}`)?.textContent).toBe('理解已有系统需要仔细研究它的行为。')
      expect(title.querySelector('a')).toBe(originalLink)
      expect(originalLink.firstChild).toBe(originalText)
      expect(originalLink.href).toBe('https://example.com/article')
      expect(originalLink.contains(title.querySelector(`.${BILINGUAL_TEXT_CLASS}`))).toBe(true)
      expect(document.querySelector('#unit-three')?.textContent).toBe('1 comment')
    } finally {
      restoreOriginalContent()
    }

    expect(document.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
    expect(title.querySelector('a')?.outerHTML).toBe(originalLinkHtml)
  })

  it('translates prose wrapped in code tags instead of restoring it as protected code', async () => {
    vi.mocked(translateText).mockResolvedValue('请将这个沙箱作为安全环境进行全面测试，并严格限制资源访问。目标是安全执行用户提供的数据转换任务。')
    document.body.innerHTML = `
      <blockquote id="research-task">
        <p><code>Put this sandbox through its paces as a fast secure environment. Explore what it would take to run untrusted Python and JavaScript code with strict limits on RAM, CPU time, network access, and filesystem access.</code></p>
        <p><code>Goal is to execute user-provided tasks safely for practical workflows such as recurring data transformations and document processing.</code></p>
      </blockquote>
    `

    const quote = document.querySelector<HTMLElement>('#research-task')!
    await handleBilingualTranslation(quote, false)

    const origin = vi.mocked(translateText).mock.calls[0]?.[0]
    const translation = quote.querySelector<HTMLElement>(`.${BILINGUAL_TEXT_CLASS}`)
    expect(origin).toContain('Put this sandbox through its paces')
    expect(origin).toContain('Goal is to execute user-provided tasks safely')
    expect(origin).not.toContain('__ONLY_TRANSLATE_INLINE_')
    expect(translation?.textContent).toContain('请将这个沙箱作为安全环境进行全面测试')
  })

  it('stacks Reddit post body translations when page styles force descendant spans inline', async () => {
    const redditUrl = new URL('https://www.reddit.com/r/odinlang/')
    Object.defineProperty(window, 'location', {
      value: redditUrl,
      configurable: true
    })
    Object.defineProperty(document, 'location', {
      value: redditUrl,
      configurable: true
    })
    vi.mocked(translateText).mockResolvedValue('这是帖子正文的译文。')

    document.body.innerHTML = `
      <style>shreddit-post [property="schema:articleBody"] span { display: inline !important; }</style>
      <shreddit-post>
        <div data-post-click-location="text-body">
          <div property="schema:articleBody">
            <p id="post-paragraph">This paragraph is rendered inside Reddit's post component.</p>
            <ul>
              <li id="post-list-item">This list item is also rendered inside Reddit's post component.</li>
            </ul>
          </div>
        </div>
      </shreddit-post>
    `
    const paragraph = document.querySelector<HTMLElement>('#post-paragraph')!
    const listItem = document.querySelector<HTMLElement>('#post-list-item')!

    await Promise.all([
      handleBilingualTranslation(paragraph, false),
      handleBilingualTranslation(listItem, false)
    ])

    for (const target of [paragraph, listItem]) {
      const insertion = target.querySelector<HTMLElement>(`.${BILINGUAL_CONTENT_CLASS}`)!
      const translation = insertion.querySelector<HTMLElement>(`.${BILINGUAL_TEXT_CLASS}`)!
      expect(insertion.firstElementChild?.tagName).toBe('BR')
      expect(insertion.lastElementChild).toBe(translation)
      expect(window.getComputedStyle(insertion).display).toBe('inline')
      expect(window.getComputedStyle(translation).display).toBe('inline')
      expect(translation.style.getPropertyPriority('display')).toBe('')
    }
  })

  it('separates inline Reddit feed paragraphs and expands their clipping containers', async () => {
    const redditUrl = new URL('https://www.reddit.com/r/odinlang/')
    Object.defineProperty(window, 'location', {
      value: redditUrl,
      configurable: true
    })
    Object.defineProperty(document, 'location', {
      value: redditUrl,
      configurable: true
    })
    vi.mocked(translateText).mockResolvedValue('Reddit Feed 段落译文。')
    document.body.innerHTML = `
      <style>
        .feed-card-clip { height: 120px; overflow: hidden; }
        .feed-card-text-preview { height: 116px; overflow: hidden; text-overflow: ellipsis; }
        [property="schema:articleBody"] > p { display: inline; }
      </style>
      <shreddit-post>
        <div id="feed-card-clip" class="feed-card-clip overflow-hidden">
          <div id="feed-body" class="md feed-card-text-preview text-ellipsis line-clamp-3" property="schema:articleBody">
            <p id="feed-first">The first paragraph should remain separate from the next paragraph.</p>
            <p id="feed-second">The second paragraph should begin after the first translation.</p>
          </div>
        </div>
      </shreddit-post>
    `

    const first = document.querySelector<HTMLElement>('#feed-first')!
    await handleBilingualTranslation(first, false)

    const insertion = first.querySelector<HTMLElement>(`.${BILINGUAL_CONTENT_CLASS}`)!
    const body = document.querySelector<HTMLElement>('#feed-body')!
    const clip = document.querySelector<HTMLElement>('#feed-card-clip')!
    expect([...insertion.children].map(child => child.tagName)).toEqual(['BR', 'SPAN', 'BR'])
    expect(body.style.height).toBe('auto')
    expect(body.style.maxHeight).toBe('none')
    expect(body.style.overflow).toBe('visible')
    expect(body.style.textOverflow).toBe('clip')
    expect(clip.style.height).toBe('auto')
    expect(clip.style.maxHeight).toBe('none')
    expect(clip.style.overflow).toBe('visible')
  })

  it('keeps normal-flow translations inline so they can wrap beside floats', async () => {
    vi.mocked(translateText).mockResolvedValue('浮动元素旁边的译文应该逐行排版。')
    document.body.innerHTML = `
      <style>.only-translate-bilingual-text { display: inline-block; }</style>
      <article>
        <figure style="float: right; width: 300px;">A floated figure</figure>
        <p id="float-paragraph">Translated prose should not become one atomic inline box beside floated content.</p>
      </article>
    `

    const paragraph = document.querySelector<HTMLElement>('#float-paragraph')!
    await handleBilingualTranslation(paragraph, false)

    const insertion = paragraph.querySelector<HTMLElement>(`.${BILINGUAL_CONTENT_CLASS}`)!
    const translation = insertion.querySelector<HTMLElement>(`.${BILINGUAL_TEXT_CLASS}`)!
    expect(insertion.firstElementChild?.tagName).toBe('BR')
    expect(window.getComputedStyle(translation).display).toBe('inline')
    expect(translation.style.display).toBe('inline')
    expect(translation.style.width).toBe('')
  })

  it('keeps marker translations inline after a structural line break', async () => {
    mockConfig.style = 11
    vi.mocked(translateText).mockResolvedValue('结构性换行后的马克笔译文。')
    document.body.innerHTML = `
      <style>
        .only-translate-bilingual-text { display: inline-block; }
        .fluent-display-marker { display: inline; }
      </style>
      <p id="marker-paragraph">Marker translations should start on their own line.</p>
    `

    const paragraph = document.querySelector<HTMLElement>('#marker-paragraph')!
    await handleBilingualTranslation(paragraph, false)

    const insertion = paragraph.querySelector<HTMLElement>(`.${BILINGUAL_CONTENT_CLASS}`)!
    const translation = insertion.querySelector<HTMLElement>(`.${BILINGUAL_TEXT_CLASS}`)!
    expect(insertion.firstElementChild?.tagName).toBe('BR')
    expect(translation.classList.contains('fluent-display-marker')).toBe(true)
    expect(window.getComputedStyle(translation).display).toBe('inline')
  })

  it('uses block insertion layout for flex translation targets in normal flow', async () => {
    vi.mocked(translateText).mockResolvedValue('研究代理会混合私有文档和外部工具。')
    document.body.innerHTML = `
      <article id="article" style="display: block;">
        <h1 id="headline" style="display: flex;">Research agents mix private documents with external tools.</h1>
      </article>
    `

    const headline = document.querySelector('#headline') as HTMLElement
    handleBilingualTranslation(headline, false)
    await new Promise(resolve => setTimeout(resolve, 0))

    const insertion = headline.querySelector<HTMLElement>(`.${BILINGUAL_CONTENT_CLASS}`)
    const translation = insertion?.querySelector<HTMLElement>(`.${BILINGUAL_TEXT_CLASS}`)
    expect(headline.style.display).toBe('block')
    expect(insertion?.querySelector('br')).toBeNull()
    expect(insertion?.style.display).toBe('block')
    expect(insertion?.style.width).toBe('100%')
    expect(translation?.style.display).toBe('block')
    expect(translation?.style.width).toBe('100%')
  })

  it('preserves flex item layout when the translation target parent is flex', async () => {
    vi.mocked(translateText).mockResolvedValue('操作按钮保持在工具栏内。')
    document.body.innerHTML = `
      <div id="toolbar" style="display: flex;">
        <span id="toolbar-copy" style="display: flex;">Action button copy stays inside a toolbar.</span>
      </div>
    `

    const copy = document.querySelector('#toolbar-copy') as HTMLElement
    handleBilingualTranslation(copy, false)
    await new Promise(resolve => setTimeout(resolve, 0))

    const insertion = copy.querySelector<HTMLElement>(`.${BILINGUAL_CONTENT_CLASS}`)
    const translation = insertion?.querySelector<HTMLElement>(`.${BILINGUAL_TEXT_CLASS}`)
    expect(copy.style.display).toBe('flex')
    expect(insertion?.querySelector('br')).toBeNull()
    expect(insertion?.style.display).toBe('')
    expect(insertion?.style.width).toBe('')
    expect(translation?.style.display).toBe('')
    expect(translation?.style.width).toBe('')
  })

  it.each(['Spring Boot', ' \nSpring\u00a0\u00a0Boot\t '])('deduplicates unchanged bilingual output %j without modifying the host', async translation => {
    document.body.innerHTML = '<p id="brand" style="max-height: 24px; overflow: hidden;"><a href="/boot">Spring Boot</a></p>'
    const paragraph = document.querySelector<HTMLElement>('#brand')!
    const originalHTML = paragraph.outerHTML
    const link = paragraph.firstChild
    vi.mocked(translateText).mockResolvedValue(translation)

    await handleBilingualTranslation(paragraph, false)

    expect(paragraph.outerHTML).toBe(originalHTML)
    expect(paragraph.firstChild).toBe(link)
    expect(paragraph.querySelector(`.${BILINGUAL_CONTENT_CLASS}, br`)).toBeNull()
    expect(mockInsertFailedTip).not.toHaveBeenCalled()
  })

  it.each(['spring boot', 'Spring Boot!', 'Spring Boot 入门'])('keeps distinct bilingual output %j', async translation => {
    document.body.innerHTML = '<p id="brand">Spring Boot</p>'
    vi.mocked(translateText).mockResolvedValue(translation)
    const paragraph = document.querySelector<HTMLElement>('#brand')!

    await handleBilingualTranslation(paragraph, false)

    expect(paragraph.querySelector(`.${BILINGUAL_TEXT_CLASS}`)?.textContent).toBe(translation)
    expect(paragraph.firstChild?.textContent).toBe('Spring Boot')
  })

  it.each([false, true])('deduplicates unchanged bilingual output after protected inline restoration (fallback: %s)', async fallback => {
    document.body.innerHTML = '<p id="brand">Use <code>Spring Boot</code>.</p>'
    const paragraph = document.querySelector<HTMLElement>('#brand')!
    const originalHTML = paragraph.innerHTML
    const code = paragraph.querySelector('code')
    vi.mocked(translateText).mockImplementation(async origin => fallback ? 'Use Spring Boot.' : origin)

    await handleBilingualTranslation(paragraph, false)

    expect(translateText).toHaveBeenCalledTimes(fallback ? 2 : 1)
    expect(paragraph.innerHTML).toBe(originalHTML)
    expect(paragraph.querySelector('code')).toBe(code)
    expect(paragraph.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
  })

  it('deduplicates unchanged bilingual output from the cache', async () => {
    vi.useFakeTimers()
    const cached = vi.spyOn(cache, 'localGet').mockReturnValue(' Spring Boot ')
    document.body.innerHTML = '<p id="brand">Spring Boot</p>'
    const paragraph = document.querySelector<HTMLElement>('#brand')!
    try {
      const translation = handleBilingualTranslation(paragraph, false)
      await vi.advanceTimersByTimeAsync(250)
      await translation

      expect(translateText).not.toHaveBeenCalled()
      expect(paragraph.textContent).toBe('Spring Boot')
      expect(paragraph.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
    } finally {
      cached.mockRestore()
      vi.useRealTimers()
    }
  })

  it('deduplicates unchanged automatic bilingual output without repeated requests or rebuilding original links on restore', async () => {
    class ImmediateIntersectionObserver {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      unobserve() {}
      disconnect() {}
    }
    class NoopMutationObserver {
      observe() {}
      disconnect() {}
    }
    vi.useFakeTimers()
    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', NoopMutationObserver)
    const sendMessage = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('browser', { runtime: { sendMessage } })
    document.body.innerHTML = '<main><p id="brand"><a href="/boot">Spring Boot</a></p></main>'
    const paragraph = document.querySelector<HTMLElement>('#brand')!
    const link = paragraph.querySelector('a')!
    const listener = vi.fn((event: Event) => event.preventDefault())
    link.addEventListener('click', listener)
    vi.mocked(translateText).mockResolvedValue('Spring Boot')

    try {
      autoTranslateEnglishPage('full')
      await vi.advanceTimersByTimeAsync(1500)

      expect(translateText).toHaveBeenCalledTimes(1)
      expect(translateText).toHaveBeenCalledWith('Spring Boot', expect.any(Object), expect.objectContaining({ allowBatch: true }))
      expect(paragraph.getAttribute(TRANSLATED_ATTR)).toBe('true')
      expect(collectDynamicTranslationNodes(paragraph, document.body, 'full')).toEqual([])
      expect(paragraph.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
      expect(sendMessage.mock.calls.map(([message]) => message)).toEqual([
        { type: PAGE_TRANSLATION_STATUS_MESSAGE, phase: 'pending' },
        { type: PAGE_TRANSLATION_STATUS_MESSAGE, phase: 'empty' }
      ])

      restoreOriginalContent()
      expect(paragraph.hasAttribute(TRANSLATED_ATTR)).toBe(false)
      expect(paragraph.hasAttribute(TRANSLATED_ID_ATTR)).toBe(false)
      expect(paragraph.querySelector('a')).toBe(link)
      link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
      expect(listener).toHaveBeenCalledTimes(1)
    } finally {
      restoreOriginalContent()
      vi.unstubAllGlobals()
      vi.useRealTimers()
    }
  })

  it('removes the complete bilingual insertion when translation is toggled off', async () => {
    vi.mocked(translateText).mockResolvedValue('切换关闭后不应残留换行节点。')
    document.body.innerHTML = `<p id="toggle-paragraph">Turning bilingual translation off restores this paragraph.</p>`
    const paragraph = document.querySelector<HTMLElement>('#toggle-paragraph')!
    const originalHTML = paragraph.innerHTML

    await handleBilingualTranslation(paragraph, false)
    expect(paragraph.querySelector(`.${BILINGUAL_CONTENT_CLASS} > br`)).not.toBeNull()

    vi.useFakeTimers()
    const removal = handleBilingualTranslation(paragraph, false)
    await vi.advanceTimersByTimeAsync(250)
    await removal

    expect(paragraph.innerHTML).toBe(originalHTML)
    expect(paragraph.classList.contains(BILINGUAL_WRAPPER_CLASS)).toBe(false)
    expect(paragraph.querySelector(`.${BILINGUAL_CONTENT_CLASS}, br`)).toBeNull()
  })

  it('restores manually inserted bilingual content without leaving translation state behind', async () => {
    vi.mocked(translateText).mockResolvedValue('全局恢复后可以再次翻译。')
    document.body.innerHTML = `<p id="restore-paragraph">Restoring the page removes every manual translation marker.</p>`
    const paragraph = document.querySelector<HTMLElement>('#restore-paragraph')!
    const originalHTML = paragraph.innerHTML

    await handleBilingualTranslation(paragraph, false)
    expect(paragraph.classList.contains(BILINGUAL_WRAPPER_CLASS)).toBe(true)

    restoreOriginalContent()

    expect(paragraph.innerHTML).toBe(originalHTML)
    expect(paragraph.classList.contains(BILINGUAL_WRAPPER_CLASS)).toBe(false)
    expect(document.querySelector(`.${BILINGUAL_CONTENT_CLASS}, .${BILINGUAL_TEXT_CLASS}`)).toBeNull()
  })

  it.each(['google', 'microsoft', 'deepseek', 'deepL', 'chromeTranslator', 'custom_test'])(
    'keeps original links interactive during %s translation-only display and restore',
    async service => {
      mockConfig.service = service
      mockConfig.display = 0
      vi.mocked(translateText).mockImplementation(async origin => origin.replace(/ (__ONLY_TRANSLATE_SLOT_\d+__) /g, '$1').replace('Read ', '阅读').replace('the docs', '文档').replace(/\.$/, '。'))
      document.body.innerHTML = '<p id="translation-only">Read <a href="/docs" title="Documentation">the docs</a>.</p>'

      const paragraph = document.querySelector('#translation-only') as HTMLElement
      const link = paragraph.querySelector('a')!
      const listener = vi.fn((event: Event) => event.preventDefault())
      link.addEventListener('click', listener)

      await handleSingleTranslation(paragraph, false)

      const insertion = paragraph.querySelector<HTMLElement>(`.${BILINGUAL_CONTENT_CLASS}`)
      expect(translateText).toHaveBeenCalledTimes(1)
      expect(translateText).toHaveBeenCalledWith('Read  __ONLY_TRANSLATE_SLOT_0__ the docs __ONLY_TRANSLATE_SLOT_1__ .', {
        scene: 'webpage',
        title: document.title,
      }, expect.any(Object))
      expect(insertion).toBeNull()
      expect(paragraph.textContent).toBe('阅读文档。')
      expect(paragraph.querySelector('a')).toBe(link)
      expect(link.textContent).toBe('文档')
      expect(link.getAttribute('href')).toBe('/docs')
      link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
      expect(listener).toHaveBeenCalledTimes(1)

      restoreOriginalContent()

      expect(paragraph.innerHTML).toBe('Read <a href="/docs" title="Documentation">the docs</a>.')
      expect(paragraph.querySelector('a')).toBe(link)
      expect(paragraph.classList.contains(BILINGUAL_WRAPPER_CLASS)).toBe(false)
      link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
      expect(listener).toHaveBeenCalledTimes(2)
    }
  )

  it('retains original links and offers retry when a provider loses structure markers', async () => {
    document.body.innerHTML = '<p id="target">Read <a href="/docs">the docs</a>.</p>'
    const target = document.querySelector<HTMLElement>('#target')!
    const originalHTML = target.innerHTML
    const link = target.querySelector('a')!
    const removeCache = vi.spyOn(cache, 'localRemove')
    vi.mocked(translateText).mockResolvedValueOnce('无法对应原结构的译文。').mockResolvedValueOnce('重试仍然缺少结构标记。')

    try {
      await handleSingleTranslation(target, false)
      expect(target.innerHTML).toBe(originalHTML)
      expect(target.querySelector('a')).toBe(link)
      expect(mockInsertFailedTip).toHaveBeenCalledTimes(1)
      expect(removeCache).toHaveBeenCalledWith(
        expect.stringContaining('__ONLY_TRANSLATE_SLOT_0__'), 'zh-Hans', expect.objectContaining({ scene: 'webpage' }),
      )

      vi.mocked(translateText).mockImplementationOnce(async origin => origin.replace(/ (__ONLY_TRANSLATE_SLOT_\d+__) /g, '$1').replace('Read ', '阅读').replace('the docs', '文档').replace(/\.$/, '。'))
      await handleSingleTranslation(target, false)
      expect(target.textContent).toBe('阅读文档。')
      expect(target.querySelector('a')).toBe(link)
      restoreOriginalContent()
      expect(target.innerHTML).toBe(originalHTML)
    } finally {
      removeCache.mockRestore()
      restoreOriginalContent()
    }
  })

  it('retries a malformed continuous sentence once with line boundaries while retaining the original link', async () => {
    document.body.innerHTML = '<p id="target">Read <a href="/docs">the docs</a>.</p>'
    const target = document.querySelector<HTMLElement>('#target')!
    const link = target.querySelector('a')!
    vi.mocked(translateText)
      .mockResolvedValueOnce('第一次响应缺少结构标记。')
      .mockImplementationOnce(async origin => origin.replace('Read ', '阅读').replace('the docs', '文档').replace(/\.$/, '。'))

    await handleSingleTranslation(target, false)
    expect(translateText).toHaveBeenCalledTimes(2)
    expect(vi.mocked(translateText).mock.calls[0]![0]).toContain(' __ONLY_TRANSLATE_SLOT_0__ ')
    expect(vi.mocked(translateText).mock.calls[1]![0]).toContain('\n__ONLY_TRANSLATE_SLOT_0__\n')
    expect(target.textContent).toBe('阅读文档。')
    expect(target.querySelector('a')).toBe(link)
    expect(mockInsertFailedTip).not.toHaveBeenCalled()
    restoreOriginalContent()
    expect(target.innerHTML).toBe('Read <a href="/docs">the docs</a>.')
  })

  it.each(['restore', 'source-update'])('does not apply line retry output after %s', async change => {
    document.body.innerHTML = '<p id="target">Read <a href="/docs">the docs</a>.</p>'
    const target = document.querySelector<HTMLElement>('#target')!
    const link = target.querySelector('a')!
    let resolveRetry!: (value: string) => void
    vi.mocked(translateText)
      .mockResolvedValueOnce('第一次响应缺少结构标记。')
      .mockReturnValueOnce(new Promise(resolve => { resolveRetry = resolve }))

    const translation = handleSingleTranslation(target, false)
    await Promise.resolve()
    expect(translateText).toHaveBeenCalledTimes(2)
    if (change === 'restore') restoreOriginalContent()
    else target.firstChild!.textContent = 'Updated by website '
    const currentHTML = target.innerHTML
    resolveRetry('阅读\n__ONLY_TRANSLATE_SLOT_0__\n文档\n__ONLY_TRANSLATE_SLOT_1__\n。')
    await translation
    expect(target.innerHTML).toBe(currentHTML)
    expect(target.querySelector('a')).toBe(link)
    expect(mockInsertFailedTip).not.toHaveBeenCalled()
  })

  it('does not add a formatting retry for an upstream rate-limit failure', async () => {
    document.body.innerHTML = '<p id="target">Read <a href="/docs">the docs</a>.</p>'
    const target = document.querySelector<HTMLElement>('#target')!
    const originalHTML = target.innerHTML
    vi.mocked(translateText).mockRejectedValueOnce(new Error('HTTP 429'))
    await handleSingleTranslation(target, false)
    expect(translateText).toHaveBeenCalledTimes(1)
    expect(target.innerHTML).toBe(originalHTML)
    expect(mockInsertFailedTip).toHaveBeenCalledTimes(1)
  })

  it('clears failed host markers and retry UI when restoring so a failed target can be selected again', () => {
    document.body.innerHTML = '<p class="only-translate-failure" id="target">Read the documentation.<span class="only-translate-retry-wrapper">Retry</span></p>'
    const target = document.querySelector<HTMLElement>('#target')!
    restoreOriginalContent()
    expect(target.classList.contains('only-translate-failure')).toBe(false)
    expect(target.querySelector('.only-translate-retry-wrapper')).toBeNull()
    expect(target.textContent).toBe('Read the documentation.')
    expect(resolveAutoTranslateTarget('full').nodes).toContain(target)
  })

  it.each(['result', 'error'])('does not apply a pending translation-only %s after restore', async outcome => {
    let resolveTranslation!: (value: string) => void
    let rejectTranslation!: (error: Error) => void
    vi.mocked(translateText).mockReturnValueOnce(new Promise((resolve, reject) => {
      resolveTranslation = resolve
      rejectTranslation = reject
    }))
    document.body.innerHTML = '<p id="target">Read <a href="/docs">the docs</a>.</p>'
    const target = document.querySelector<HTMLElement>('#target')!
    const originalHTML = target.innerHTML
    const link = target.querySelector('a')!
    const pending = handleSingleTranslation(target, false)
    restoreOriginalContent()
    if (outcome === 'result') resolveTranslation('已经取消的旧译文')
    else rejectTranslation(new Error('Late provider failure'))
    await pending

    expect(target.innerHTML).toBe(originalHTML)
    expect(target.querySelector('a')).toBe(link)
    expect(mockInsertFailedTip).not.toHaveBeenCalled()
    expect(target.hasAttribute(TRANSLATED_ATTR)).toBe(false)
  })

  it('uses the direction of original text rather than DOM markers for bidirectional translation', async () => {
    document.body.innerHTML = '<p id="target">阅读<a href="/docs">文档</a>。</p>'
    vi.mocked(resolveTranslationDirection).mockReturnValueOnce({ sourceLang: 'zh-Hans', targetLang: 'en', shouldTranslate: true })
    vi.mocked(translateText).mockImplementationOnce(async origin => origin.replace(/ (__ONLY_TRANSLATE_SLOT_\d+__) /g, '$1').replace('阅读', 'Read ').replace('文档', 'the docs').replace('。', '.'))
    const target = document.querySelector<HTMLElement>('#target')!

    await handleSingleTranslation(target, false)
    expect(resolveTranslationDirection).toHaveBeenCalledWith('阅读文档。')
    expect(translateText).toHaveBeenCalledWith(
      expect.stringContaining('__ONLY_TRANSLATE_SLOT_0__'), expect.any(Object),
      expect.objectContaining({ sourceLangHint: 'zh-Hans', targetLangHint: 'en' }),
    )
    expect(target.textContent).toBe('Read the docs.')
    restoreOriginalContent()
    expect(target.textContent).toBe('阅读文档。')
  })

  it('sends only the page title when translating a heading', async () => {
    vi.mocked(translateText).mockResolvedValue('如何部署')
    document.body.innerHTML = `
      <article>
        <h2 id="heading">How to deploy</h2>
        <p>The deployment requires a signed browser extension package.</p>
      </article>
    `

    await handleSingleTranslation(document.querySelector('#heading') as HTMLElement, false)

    expect(translateText).toHaveBeenCalledWith('How to deploy', {
      scene: 'webpage',
      title: document.title,
    }, expect.any(Object))
  })

  it('toggles Google translation-only off without retranslating', async () => {
    mockConfig.service = 'google'
    mockConfig.display = 0
    vi.mocked(translateText).mockResolvedValue('安全恢复原文。')
    document.body.innerHTML = '<p id="toggle-only">Restoring the original should preserve this node.</p>'
    const paragraph = document.querySelector('#toggle-only') as HTMLElement
    const originalTextNode = paragraph.firstChild

    await handleSingleTranslation(paragraph, false)
    expect(paragraph.textContent).toContain('安全恢复原文。')

    vi.useFakeTimers()
    const removal = handleSingleTranslation(paragraph, false)
    await vi.advanceTimersByTimeAsync(250)
    await removal

    expect(paragraph.textContent).toBe('Restoring the original should preserve this node.')
    expect(paragraph.firstChild).toBe(originalTextNode)
    expect(translateText).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('restores automatic Google translation-only targets without rebuilding their DOM', async () => {
    class ImmediateIntersectionObserver {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }
    class NoopMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }

    mockConfig.service = 'google'
    mockConfig.display = 0
    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', NoopMutationObserver)
    vi.mocked(translateText).mockImplementation(async origin => origin
      .replace(/ (__ONLY_TRANSLATE_SLOT_\d+__) /g, '$1')
      .replace('Automatic translation keeps ', '自动翻译保留')
      .replace('the original link', '原始链接')
      .replace(' available for restoration.', '供点击和恢复。'))
    document.body.innerHTML = `
      <main>
        <article>
          <p id="automatic-only">Automatic translation keeps <a href="/original">the original link</a> available for restoration.</p>
        </article>
      </main>
    `

    const paragraph = document.querySelector('#automatic-only') as HTMLElement
    const link = paragraph.querySelector('a')!
    autoTranslateEnglishPage('smart')
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(paragraph.getAttribute(TRANSLATED_ATTR)).toBe('true')
    expect(paragraph.textContent).toContain('自动翻译保留原始链接供点击和恢复。')
    expect(paragraph.querySelector('a')).toBe(link)
    expect(link.getAttribute('href')).toBe('/original')

    restoreOriginalContent()

    expect(paragraph.querySelector('a')).toBe(link)
    expect(paragraph.getAttribute(TRANSLATED_ATTR)).toBeNull()
    expect(paragraph.getAttribute(TRANSLATED_ID_ATTR)).toBeNull()
    expect(paragraph.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
  })

  it('does not replace host updates that arrive while Google translation-only is pending', async () => {
    let resolveTranslation!: (value: string) => void
    mockConfig.service = 'google'
    mockConfig.display = 0
    vi.mocked(translateText).mockReturnValue(new Promise(resolve => {
      resolveTranslation = resolve
    }))
    document.body.innerHTML = '<p id="pending-only">Original content before the request.</p>'
    const paragraph = document.querySelector('#pending-only') as HTMLElement

    const translation = handleSingleTranslation(paragraph, false)
    paragraph.firstChild!.textContent = 'Updated by the host while translation was pending.'
    resolveTranslation('请求开始时对应的旧译文。')
    await translation

    expect(paragraph.textContent).toContain('Updated by the host while translation was pending.')
    expect(paragraph.textContent).not.toContain('请求开始时对应的旧译文。')
    expect(paragraph.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
    expect(mockInsertFailedTip).not.toHaveBeenCalled()
  })

  it('restores bilingual direct text wrappers without disturbing nested child blocks', async () => {
    vi.mocked(translateText).mockResolvedValue('Translated log event.')
    document.body.innerHTML = `
      <article>
        <ul>
          <li id="first-event">
            <em id="first-label">Log Event:</em> Pinging Server West-2 for redundancy check.
            <ul id="nested-list">
              <li id="first-verdict"><em>Filter Verdict:</em> <strong>Hide.</strong> (Low Stakes, High Technicality).</li>
            </ul>
          </li>
        </ul>
      </article>
    `

    const target = grabNode(document.querySelector('#first-label')) as HTMLElement

    expect(target.getAttribute('data-fr-direct-text-target')).toBe('true')

    handleBilingualTranslation(target, false)
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(target.querySelector('.only-translate-bilingual-content')?.textContent).toContain('Translated log event.')
    expect(document.querySelector('#first-verdict')?.textContent).toContain('Filter Verdict:')

    restoreOriginalContent()

    expect(document.querySelector('[data-fr-direct-text-target="true"]')).toBeNull()
    expect(document.querySelector('.only-translate-bilingual-content')).toBeNull()
    expect(document.querySelector('#first-label')?.parentElement?.id).toBe('first-event')
    expect(document.querySelector('#nested-list > #first-verdict')?.textContent).toContain('Filter Verdict:')
  })

  it('inserts and restores bilingual translations line by line around authored br elements', async () => {
    vi.mocked(translateText)
      .mockResolvedValueOnce('第一行译文')
      .mockResolvedValueOnce('第二行译文')
      .mockResolvedValueOnce('第三行译文')
    document.body.innerHTML = `
      <main>
        <div id="lyrics">First lyric line<br>Second <em id="lyric-emphasis">lyric</em> line<br><br>Third lyric line</div>
      </main>
    `
    const lyrics = document.querySelector<HTMLElement>('#lyrics')!
    const originalHTML = lyrics.innerHTML
    const wrappers = grabAllNode(lyrics)
      .filter((node): node is HTMLElement => node instanceof HTMLElement && node.hasAttribute(DIRECT_TEXT_TARGET_ATTR))

    expect(wrappers.map(node => node.textContent?.trim())).toEqual([
      'First lyric line',
      'Second lyric line',
      'Third lyric line'
    ])

    for (const wrapper of wrappers) {
      await handleBilingualTranslation(wrapper, false)
    }

    expect(wrappers.map(wrapper =>
      wrapper.querySelector(`.${BILINGUAL_TEXT_CLASS}`)?.textContent
    )).toEqual(['第一行译文', '第二行译文', '第三行译文'])
    expect(wrappers.every(wrapper =>
      wrapper.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)?.firstElementChild?.tagName === 'BR'
    )).toBe(true)
    expect(lyrics.querySelectorAll(':scope > br')).toHaveLength(3)
    expect(document.querySelector('#lyric-emphasis')?.closest(`[${DIRECT_TEXT_TARGET_ATTR}="true"]`)).toBe(wrappers[1])

    restoreOriginalContent()

    expect(lyrics.innerHTML).toBe(originalHTML)
    expect(lyrics.querySelector(`[${DIRECT_TEXT_TARGET_ATTR}="true"], .${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
  })

  it('grows compound card sections and restores independently translated fields without losing the link or logo', async () => {
    mockConfig.translationScope = 'full'
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/compound-card-flow.html', 'utf8')
    const link = document.getElementById('case-link')!
    const original = link.outerHTML
    const logo = link.querySelector('img')!
    const title = document.getElementById('case-copy')!
    const description = document.getElementById('case-description')!
    const listener = vi.fn((event: Event) => event.preventDefault())
    link.addEventListener('click', listener)
    vi.mocked(translateText).mockResolvedValue('足够长的中文译文，用于检查标题和独立底部信息都能保留在原卡片内。')
    try {
      await Promise.all([title, description].map(node => handleBilingualTranslation(node, false)))
      expect(document.getElementById('case-head')!.style.height).toBe('auto')
      expect(document.getElementById('case-foot')!.style.height).toBe('auto')
      expect(document.getElementById('case-frame')!.style.minHeight).toBe('min-content')
      description.querySelector<HTMLElement>(`.${BILINGUAL_TEXT_CLASS}`)!.click()
      expect(listener).toHaveBeenCalledTimes(1)
      restoreOriginalContent()
      expect(link.outerHTML).toBe(original)
      expect(link.querySelector('img')).toBe(logo)
      expect(document.getElementById('case-link')).toBe(link)
    } finally { restoreOriginalContent() }
  })

  it.each([
    { scope: 'full', display: 1, service: 'microsoft', pending: false },
    { scope: 'full', display: 0, service: 'microsoft', pending: false },
    { scope: 'full', display: 0, service: 'google', pending: false },
    { scope: 'full', display: 1, service: 'microsoft', pending: true },
    { scope: 'full', display: 0, service: 'google', pending: true },
    { scope: 'smart', display: 1, service: 'microsoft', pending: false },
    { scope: 'smart', display: 0, service: 'google', pending: false }
  ])('translates and restores the complete newline JD in $scope with $service display $display pending $pending', async ({ scope, display, service, pending }) => {
    class ImmediateIntersectionObserver {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      unobserve() {}
      disconnect() {}
      takeRecords() { return [] }
    }
    class NoopMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() { return [] }
    }
    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', NoopMutationObserver)
    mockConfig.display = display
    mockConfig.service = service
    let finishPending!: (text: string) => void
    if (pending) {
      vi.mocked(translateText).mockReturnValue(new Promise(resolve => { finishPending = resolve }))
    } else {
      vi.mocked(translateText).mockResolvedValue('这一段的中文译文。')
    }
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/liepin-preserved-newline-jd.html', 'utf8')
    const host = document.querySelector<HTMLElement>('#job-description')!
    if (scope === 'full') {
      document.body.replaceChildren(host)
    } else {
      Object.defineProperty(window, 'location', { value: new URL('https://www.liepin.com/job/1985555579.shtml'), configurable: true })
    }
    const originalText = host.textContent
    const originalHTML = host.innerHTML
    const originalNode = host.firstChild
    try {
      autoTranslateEnglishPage(scope)
      await new Promise(resolve => setTimeout(resolve, 0))
      const wrappers = Array.from(host.querySelectorAll<HTMLElement>(`[${DIRECT_TEXT_TARGET_ATTR}="true"]`))
      expect(wrappers).toHaveLength(11)
      if (scope === 'full') expect(translateText).toHaveBeenCalledTimes(11)
      if (!pending) {
        expect(wrappers.every(wrapper => wrapper.textContent!.includes('这一段的中文译文。'))).toBe(true)
        if (display === 1) expect(host.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}`)).toHaveLength(11)
      }
      restoreOriginalContent()
      if (pending) {
        finishPending('取消后迟到的译文。')
        await new Promise(resolve => setTimeout(resolve, 0))
      }
      expect(host.textContent).toBe(originalText)
      expect(host.innerHTML).toBe(originalHTML)
      expect(host.childNodes).toHaveLength(1)
      if (display === 1 || service === 'google') expect(host.firstChild).toBe(originalNode)
      expect(host.querySelector(`[${DIRECT_TEXT_TARGET_ATTR}="true"], .${BILINGUAL_CONTENT_CLASS}, [${TRANSLATED_ATTR}]`)).toBeNull()
    } finally {
      restoreOriginalContent()
      vi.unstubAllGlobals()
    }
  })

  it('reuses hard-break line wrappers during dynamic rescans', () => {
    document.body.innerHTML = `
      <article id="story">
        <p>Existing article paragraph keeps the dynamic content inside smart scope.</p>
        <div id="dynamic-lyrics">First dynamic lyric line<br>Second dynamic lyric line</div>
      </article>
    `
    const story = document.querySelector<HTMLElement>('#story')!
    const lyrics = document.querySelector<HTMLElement>('#dynamic-lyrics')!

    const firstScan = collectDynamicTranslationNodes(
      lyrics,
      story,
      'smart',
      { siteCompatMode: 'smart' }
    )
    const firstWrappers = Array.from(lyrics.querySelectorAll<HTMLElement>(`[${DIRECT_TEXT_TARGET_ATTR}="true"]`))

    const secondScan = collectDynamicTranslationNodes(
      lyrics,
      story,
      'smart',
      { siteCompatMode: 'smart' }
    )
    const secondWrappers = Array.from(lyrics.querySelectorAll<HTMLElement>(`[${DIRECT_TEXT_TARGET_ATTR}="true"]`))

    expect(firstWrappers.map(node => node.textContent?.trim())).toEqual([
      'First dynamic lyric line',
      'Second dynamic lyric line'
    ])
    expect(secondWrappers).toEqual(firstWrappers)
    expect(firstScan).toEqual(expect.arrayContaining(firstWrappers))
    expect(secondScan).toEqual(expect.arrayContaining(firstWrappers))
  })

  it('collects nested list direct text and child blocks as separate auto translation targets', () => {
    document.body.innerHTML = `
      <article>
        <p>The audit was to decide what to keep invisible in the Meridian example.</p>
        <ul>
          <li id="first-event">
            <em id="first-label">Log Event:</em> Pinging Server West-2 for redundancy check.
            <ul>
              <li id="first-verdict"><em>Filter Verdict:</em> <strong>Hide.</strong> (Low Stakes, High Technicality).</li>
            </ul>
          </li>
          <li id="second-event">
            <em id="second-label">Log Event:</em> Comparing repair estimate to BlueBook value.
            <ul>
              <li id="second-verdict"><em>Filter Verdict:</em> <strong>Show.</strong> (High Stakes, impacts user's payout).</li>
            </ul>
          </li>
        </ul>
      </article>
    `

    const target = resolveAutoTranslateTarget('smart')
    const texts = target.nodes.map(node => node.textContent?.replace(/\s+/g, ' ').trim())

    expect(texts).toContain('Log Event: Pinging Server West-2 for redundancy check.')
    expect(texts).toContain('Filter Verdict: Hide. (Low Stakes, High Technicality).')
    expect(texts).toContain('Log Event: Comparing repair estimate to BlueBook value.')
    expect(texts).toContain("Filter Verdict: Show. (High Stakes, impacts user's payout).")
    expect(texts).not.toContain('Log Event: Pinging Server West-2 for redundancy check. Filter Verdict: Hide. (Low Stakes, High Technicality).')
  })

  it('inserts one bilingual translation per nested list paragraph and preserves inline code', async () => {
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/section-with-nested-lists.html', 'utf8')
    const paragraphs = Array.from(document.querySelectorAll<HTMLElement>('section p'))
    const code = paragraphs[0].querySelector('code')
    vi.mocked(translateText).mockImplementation(async source => {
      const codePlaceholder = source.match(/__ONLY_TRANSLATE_INLINE_\d+_[a-z0-9]+__/)?.[0]
      return `测试译文。${codePlaceholder ?? ''}`
    })

    try {
      for (const node of resolveAutoTranslateTarget('smart').nodes) {
        await handleBilingualTranslation(node as HTMLElement, false)
      }

      for (const paragraph of paragraphs) {
        expect(paragraph.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}`)).toHaveLength(1)
      }
      const translatedCode = paragraphs[0].querySelector(`.${BILINGUAL_CONTENT_CLASS} code`)
      expect(translatedCode?.textContent).toBe('start()')
      expect(paragraphs[0].querySelector('code')).toBe(code)
      expect(document.querySelectorAll(`section .${BILINGUAL_CONTENT_CLASS}`)).toHaveLength(paragraphs.length + 2)
    } finally {
      restoreOriginalContent()
    }
  })

  it('recovers readable article segments without treating section names as purpose declarations', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://segmented-article.example/story'),
      configurable: true
    })
    document.body.innerHTML = `
      <main>
        <article id="story">
          <header><h1>A long article split into several content sections</h1></header>
          <div class="story-content">
            <p id="opening">The opening paragraph contains enough readable prose to establish that this is the beginning of the article rather than a navigation item.</p>
          </div>
          <div class="ad-content">
            <p id="advertisement">Advertisement copy should remain outside the recovered reading targets even when it contains a complete sentence.</p>
          </div>
          <div id="selected-segment" class="story-content">
            <h2 id="section-title">The selected middle section</h2>
            <p id="middle-copy">The middle paragraph represents the content root that a density-based detector selected from the longer segmented article.</p>
          </div>
          <section class="related-content">
            <p id="related-copy">A related story teaser should not become part of the article merely because it also uses a content class.</p>
          </section>
          <div class="story-content">
            <blockquote id="ending-quote">The final quoted passage remains part of the article after another layout boundary and must be recovered with the opening section.</blockquote>
          </div>
          <div class="author-content">
            <p id="author-copy">The author biography should remain excluded from the translation targets recovered for the segmented article.</p>
          </div>
        </article>
      </main>
    `

    const contentRoot = document.querySelector('#selected-segment')!
    const scanContext = createScanContext()
    const decisions = collectTranslationTargets(contentRoot, {
      mode: 'smart',
      scope: 'smart',
      contentRoot,
      grabOptions: {
        siteCompatMode: 'smart',
        scanContext
      }
    }, { includeSupplemental: true })
    const ids = decisions.map(decision => decision.target.id)

    expect(ids).toEqual(expect.arrayContaining(['opening', 'section-title', 'middle-copy', 'ending-quote']))
    expect(ids).not.toContain('advertisement')
    // No destination link, recommendation label or control establishes this
    // module's purpose. A class name alone cannot veto its readable paragraph.
    expect(ids).toContain('related-copy')
    // This is a full paragraph in the article; no author identity field, link or
    // control supplies metadata evidence beyond the container's class name.
    expect(ids).toContain('author-copy')
  })

  it('unwraps direct text wrappers that are discarded during target collection', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://direct-wrapper-test.example/article'),
      configurable: true
    })
    document.body.innerHTML = `
      <article>
        <ul>
          <li id="first-event">
            <em id="first-label">Log Event:</em> Pinging Server West-2 for redundancy check.
            <ul>
              <li id="first-verdict"><em>Filter Verdict:</em> <strong>Hide.</strong> (Low Stakes, High Technicality).</li>
            </ul>
          </li>
        </ul>
      </article>
    `

    siteProfiles.push({
      id: 'direct-wrapper-test',
      domains: ['direct-wrapper-test.example'],
      skipTarget: (element) => element.hasAttribute(DIRECT_TEXT_TARGET_ATTR)
        ? { policy: 'hard-skip', reason: 'test-direct-wrapper-skip' }
        : undefined
    })

    try {
      const decisions = collectTranslationTargets(document.body, {
        mode: 'smart',
        scope: 'smart',
        contentRoot: document.body,
        grabOptions: {
          siteCompatMode: 'smart'
        }
      }, { includeSupplemental: false })

      expect(decisions.some(decision => decision.target.hasAttribute(DIRECT_TEXT_TARGET_ATTR))).toBe(false)
      expect(document.querySelector(`[${DIRECT_TEXT_TARGET_ATTR}="true"]`)).toBeNull()
      expect(document.querySelector('#first-label')?.parentElement?.id).toBe('first-event')
      expect(document.querySelector('#first-event > ul > #first-verdict')).not.toBeNull()
    } finally {
      siteProfiles.pop()
    }
  })

  it('keeps already translated direct text wrappers during dynamic rescans', () => {
    document.body.innerHTML = `
      <article id="story">
        <ul>
          <li id="first-event">
            <em id="first-label">Log Event:</em> Pinging Server West-2 for redundancy check.
            <ul>
              <li id="first-verdict"><em>Filter Verdict:</em> <strong>Hide.</strong> (Low Stakes, High Technicality).</li>
            </ul>
          </li>
        </ul>
      </article>
    `

    const wrapper = grabNode(document.querySelector('#first-label')) as HTMLElement
    wrapper.setAttribute(TRANSLATED_ATTR, 'true')

    const nodes = collectDynamicTranslationNodes(
      document.querySelector('#first-event')!,
      document.querySelector('#story')!,
      'smart',
      { siteCompatMode: 'smart' }
    )

    expect(document.querySelector(`[${DIRECT_TEXT_TARGET_ATTR}="true"]`)).toBe(wrapper)
    expect(document.querySelector('#first-label')?.closest(`[${DIRECT_TEXT_TARGET_ATTR}="true"]`)).toBe(wrapper)
    expect(wrapper.getAttribute(TRANSLATED_ATTR)).toBe('true')
    expect(nodes).not.toContain(wrapper)
  })

  it('cleans hover direct text wrappers when translation direction skips the target text', () => {
    vi.useFakeTimers()
    vi.mocked(shouldTranslateText).mockReturnValue(false)
    document.body.innerHTML = `
      <article>
        <ul>
          <li id="first-event">
            <em id="first-label">Log Event:</em> Pinging Server West-2 for redundancy check.
            <ul>
              <li id="first-verdict"><em>Filter Verdict:</em> <strong>Hide.</strong> (Low Stakes, High Technicality).</li>
            </ul>
          </li>
        </ul>
      </article>
    `

    const label = document.querySelector('#first-label') as Element
    const elementFromPoint = vi.spyOn(document, 'elementFromPoint').mockReturnValue(label)

    try {
      handleTranslation(12, 34)
      vi.runAllTimers()

      expect(shouldTranslateText).toHaveBeenCalledWith(expect.stringContaining('Log Event:'))
      expect(translateText).not.toHaveBeenCalled()
      expect(document.querySelector(`[${DIRECT_TEXT_TARGET_ATTR}="true"]`)).toBeNull()
      expect(document.querySelector('#first-label')?.parentElement?.id).toBe('first-event')
      expect(document.querySelector('#first-event > ul > #first-verdict')).not.toBeNull()
    } finally {
      elementFromPoint.mockRestore()
      vi.useRealTimers()
      restoreOriginalContent()
    }
  })

  it('clears auto-translation markers when a bilingual translation is cancelled before insertion', async () => {
    class ImmediateIntersectionObserver {
      constructor(
        private readonly callback: IntersectionObserverCallback
      ) {}

      observe(target: Element) {
        this.callback([
          {
            isIntersecting: true,
            target
          } as IntersectionObserverEntry
        ], this as unknown as IntersectionObserver)
      }

      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }
    class NoopMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }

    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', NoopMutationObserver)
    vi.mocked(translateText).mockImplementation(() => Promise.reject(Object.assign(new Error('Translation cancelled'), {
      name: 'TranslationCancelledError'
    })))
    Object.defineProperty(window, 'location', {
      value: new URL('https://arstechnica.com/gadgets/2026/06/20-years-of-intel-macs-why-apple-switched-and-why-it-switched-again/'),
      configurable: true
    })
    document.body.innerHTML = `
      <main id="main">
        <article>
          <h1>20 years of Intel Macs</h1>
          <p>Apple switched the Mac to Intel processors after years of internal experiments and shipping constraints.</p>
          <figure class="ars-wp-img-shortcode id-2159213 align-fullwidth">
            <figcaption>
              <div class="caption">
                <div class="caption-icon"></div>
                <div id="powerbook-caption" class="caption-content">
                  An early 2000s-era titanium PowerBook G4 running Mac OS X Leopard. Apple was never able to squeeze the PowerPC G5 into a laptop.
                  <span class="caption-credit">Credit: Andrew Cunningham</span>
                </div>
              </div>
            </figcaption>
          </figure>
        </article>
      </main>
    `

    try {
      autoTranslateEnglishPage('smart')
      await new Promise(resolve => setTimeout(resolve, 0))

      const caption = document.querySelector('#powerbook-caption') as HTMLElement
      expect(caption.hasAttribute(TRANSLATED_ATTR)).toBe(false)
      expect(caption.hasAttribute(TRANSLATED_ID_ATTR)).toBe(false)
      expect(caption.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
    } finally {
      restoreOriginalContent()
    }
  })

  it('stops webpage translation and asks for one refresh when the extension context is invalidated', async () => {
    vi.mocked(translateText).mockRejectedValue(new Error('Extension context invalidated.'))
    document.body.innerHTML = `
      <article>
        <p id="first">The first uncached paragraph needs the extension runtime.</p>
        <p id="second">The second uncached paragraph would fail for the same reason.</p>
      </article>
    `

    document.querySelectorAll<HTMLElement>('p').forEach((node, index) => {
      node.setAttribute(TRANSLATED_ATTR, 'true')
      node.setAttribute(TRANSLATED_ID_ATTR, `failed-${index}`)
    })

    try {
      await Promise.all([
        handleBilingualTranslation(document.querySelector('#first')!, false),
        handleBilingualTranslation(document.querySelector('#second')!, false)
      ])

      expect(mockCancelAllTranslations).toHaveBeenCalledTimes(1)
      expect(mockShowExtensionReloadedTip).toHaveBeenCalledTimes(1)
      expect(mockInsertFailedTip).not.toHaveBeenCalled()
      expect(document.querySelector(`[${TRANSLATED_ATTR}="true"]`)).toBeNull()
      expect(document.querySelector(`[${TRANSLATED_ID_ATTR}]`)).toBeNull()
    } finally {
      restoreOriginalContent()
    }
  })

  it('retries stale bilingual auto-translation markers that have no inserted translation', async () => {
    class ImmediateIntersectionObserver {
      constructor(
        private readonly callback: IntersectionObserverCallback
      ) {}

      observe(target: Element) {
        this.callback([
          {
            isIntersecting: true,
            target
          } as IntersectionObserverEntry
        ], this as unknown as IntersectionObserver)
      }

      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }
    class NoopMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }

    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', NoopMutationObserver)
    vi.mocked(translateText).mockImplementation((origin: string) => {
      if (origin.includes('PowerBook G4')) {
        return Promise.resolve('早期 2000 年代钛金属 PowerBook G4 运行 Mac OS X Leopard。')
      }
      return Promise.resolve(`translated: ${origin}`)
    })
    Object.defineProperty(window, 'location', {
      value: new URL('https://arstechnica.com/gadgets/2026/06/20-years-of-intel-macs-why-apple-switched-and-why-it-switched-again/'),
      configurable: true
    })
    document.body.innerHTML = `
      <main id="main">
        <article>
          <h1>20 years of Intel Macs</h1>
          <p>Apple switched the Mac to Intel processors after years of internal experiments and shipping constraints.</p>
          <figure class="ars-wp-img-shortcode id-2159213 align-fullwidth">
            <figcaption>
              <div class="caption">
                <div class="caption-icon"></div>
                <div
                  id="powerbook-caption"
                  class="caption-content"
                  ${TRANSLATED_ATTR}="true"
                  ${TRANSLATED_ID_ATTR}="fr-node-3"
                >
                  An early 2000s-era titanium PowerBook G4 running Mac OS X Leopard. Apple was never able to squeeze the PowerPC G5 into a laptop.
                  <span class="caption-credit">Credit: Andrew Cunningham</span>
                </div>
              </div>
            </figcaption>
          </figure>
        </article>
      </main>
    `

    try {
      autoTranslateEnglishPage('smart')
      await new Promise(resolve => setTimeout(resolve, 0))
      await new Promise(resolve => setTimeout(resolve, 0))

      const caption = document.querySelector('#powerbook-caption') as HTMLElement
      expect(caption.getAttribute(TRANSLATED_ATTR)).toBe('true')
      expect(caption.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)?.textContent).toContain('PowerBook G4')
    } finally {
      restoreOriginalContent()
    }
  })

  it('keeps existing bilingual content when auto translation rescans a node missing its translated marker', async () => {
    class ImmediateIntersectionObserver {
      constructor(
        private readonly callback: IntersectionObserverCallback
      ) {}

      observe(target: Element) {
        this.callback([
          {
            isIntersecting: true,
            target
          } as IntersectionObserverEntry
        ], this as unknown as IntersectionObserver)
      }

      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }
    class NoopMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }

    vi.useFakeTimers()
    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', NoopMutationObserver)
    vi.mocked(translateText).mockResolvedValue('不应重新翻译这条标注。')
    Object.defineProperty(window, 'location', {
      value: new URL('https://arstechnica.com/gadgets/2026/06/20-years-of-intel-macs-why-apple-switched-and-why-it-switched-again/'),
      configurable: true
    })
    document.body.innerHTML = `
      <main id="main">
        <article>
          <h1>20 years of Intel Macs</h1>
          <p>Apple switched the Mac to Intel processors after years of internal experiments and shipping constraints.</p>
          <figure class="ars-wp-img-shortcode id-2159213 align-fullwidth">
            <figcaption>
              <div class="caption">
                <div class="caption-icon"></div>
                <div id="powerbook-caption" class="caption-content ${BILINGUAL_WRAPPER_CLASS}">
                  An early 2000s-era titanium PowerBook G4 running Mac OS X Leopard. Apple was never able to squeeze the PowerPC G5 into a laptop.
                  <span class="caption-credit">Credit: Andrew Cunningham</span>
                  <span class="${BILINGUAL_CONTENT_CLASS}">早期 2000 年代钛金属 PowerBook G4 运行 Mac OS X Leopard。</span>
                </div>
              </div>
            </figcaption>
          </figure>
        </article>
      </main>
    `

    try {
      autoTranslateEnglishPage('smart')
      await vi.runAllTimersAsync()

      const caption = document.querySelector('#powerbook-caption') as HTMLElement
      expect(caption.getAttribute(TRANSLATED_ATTR)).toBe('true')
      expect(caption.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)?.textContent).toContain('钛金属 PowerBook G4')
      expect(translateText).not.toHaveBeenCalledWith(
        expect.stringContaining('PowerBook G4'),
        expect.objectContaining({ scene: 'webpage' }),
      )
    } finally {
      vi.useRealTimers()
      restoreOriginalContent()
    }
  })

  it('does not clean stale bilingual markers while an auto translation pass is already active', () => {
    class PassiveIntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }
    class NoopMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }

    vi.stubGlobal('IntersectionObserver', PassiveIntersectionObserver)
    vi.stubGlobal('MutationObserver', NoopMutationObserver)
    Object.defineProperty(window, 'location', {
      value: new URL('https://arstechnica.com/gadgets/2026/06/20-years-of-intel-macs-why-apple-switched-and-why-it-switched-again/'),
      configurable: true
    })
    document.body.innerHTML = `
      <main id="main">
        <article>
          <h1>20 years of Intel Macs</h1>
          <p>Apple switched the Mac to Intel processors after years of internal experiments and shipping constraints.</p>
          <p id="active-pass-seed">The Intel Mac era changed Apple's laptop lineup for years.</p>
        </article>
      </main>
    `

    try {
      autoTranslateEnglishPage('smart')

      const staleCaption = document.createElement('div')
      staleCaption.id = 'stale-caption'
      staleCaption.className = 'caption-content'
      staleCaption.setAttribute(TRANSLATED_ATTR, 'true')
      staleCaption.setAttribute(TRANSLATED_ID_ATTR, 'fr-node-99')
      staleCaption.textContent = 'An early 2000s-era titanium PowerBook G4 running Mac OS X Leopard.'
      document.querySelector('article')?.appendChild(staleCaption)

      autoTranslateEnglishPage('smart')

      expect(staleCaption.getAttribute(TRANSLATED_ATTR)).toBe('true')
      expect(staleCaption.getAttribute(TRANSLATED_ID_ATTR)).toBe('fr-node-99')
    } finally {
      restoreOriginalContent()
    }
  })

  it('appends GitHub search sponsor translations beside the sponsor paragraph', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://github.com/search?q=openclaw&type=repositories'),
      configurable: true
    })
    document.body.innerHTML = `
      <div class="Search-module__rightSidebar__S4cSw">
        <div id="sponsor-card" class="MarketingSuggestion-module__container__vEhi4">
          <h2 class="MarketingSuggestion-module__heading__R5sp4">Sponsor open source projects you depend on</h2>
          <span id="sponsor-copy" class="MarketingSuggestion-module__description__X3VPv">
            Contributors are working behind the scenes to make open source better for everyone--give them the help and recognition they deserve.
          </span>
          <a href="/sponsors/explore">Explore sponsorable projects</a>
        </div>
      </div>
    `

    const card = document.querySelector<HTMLElement>('#sponsor-card')!
    const paragraph = document.querySelector<HTMLElement>('#sponsor-copy')!
    const appendTarget = getBilingualAppendTarget(card, {
      mode: 'smart',
      scope: 'smart',
      contentRoot: document.body
    })

    expect(appendTarget).toBe(paragraph)
  })

  it('keeps GitHub search sidebar translations attached to the sponsor copy', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://github.com/search?q=openclaw&type=repositories'),
      configurable: true
    })
    document.body.innerHTML = `
      <div id="right-column" class="Search-module__rightSidebar__S4cSw">
        <div class="SecondarySuggestions-module__container__SiYxU">
          <div class="MarketingSuggestion-module__container__vEhi4">
            <h2 class="MarketingSuggestion-module__heading__R5sp4">Sponsor open source projects you depend on</h2>
            <span id="sponsor-copy" class="MarketingSuggestion-module__description__X3VPv">
            Contributors are working behind the scenes to make open source better for everyone--give them the help and recognition they deserve.
            </span>
            <a href="/sponsors/explore">Explore sponsorable projects</a>
          </div>
          <div id="protip" class="MiniTip-module__container__VcJrj">
            ProTip! Press the / key to activate the search input again and adjust your query.
          </div>
        </div>
      </div>
    `

    const sidebar = document.querySelector<HTMLElement>('#right-column')!
    const copy = document.querySelector<HTMLElement>('#sponsor-copy')!
    const appendTarget = getBilingualAppendTarget(sidebar, {
      mode: 'smart',
      scope: 'smart',
      contentRoot: document.body
    })

    expect(appendTarget).toBe(copy)

    const target = resolveAutoTranslateTarget('smart')
    const ids = target.nodes.map((node) => node.id)

    expect(ids).toContain('sponsor-copy')
    expect(ids).not.toContain('right-column')
    expect(ids).not.toContain('protip')
  })

  it('collects every readable list item in a VitePress article list', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://danielmiessler.com/blog/companies-graph-of-algorithms'),
      configurable: true
    })
    document.body.innerHTML = `
      <div class="dp-doc">
        <div>
          <p>Well, let's say that your company takes pictures, cleans them up, stylizes them, and adds a caption--which customers can then download in a large format.</p>
          <p>The company started in the early 2000's, founded by an artist/photographer, and here's how it works:</p>
          <p><img src="/images/graph-of-algorithms-memories-workflow.png" alt="Memories Company Workflow"></p>
          <ul>
            <li id="upload">The user uploads the best quality digital image that you have of the photo, or sends it to the company</li>
            <li id="scan"><em>Memories</em> receives it and does a high-quality scan--checking quality and repairing any damage using old-school photography techniques + Photoshop</li>
            <li id="stylize">Then they stylize the image in some kind of way, like Retro, Cinematic, Family, whatever--and add a caption</li>
            <li id="download">Then they let you download the image or they send you prints.</li>
          </ul>
          <p>Simple enough, and for anyone into computers you will recognize this as a series of steps, aka--an algorithm.</p>
        </div>
      </div>
    `

    const target = resolveAutoTranslateTarget('smart')
    const ids = target.nodes.map(node => node.id)

    expect(ids).toContain('upload')
    expect(ids).toContain('scan')
    expect(ids).toContain('stylize')
    expect(ids).toContain('download')
  })

  describe('ACL Anthology paper metadata', () => {
    beforeEach(() => {
      Object.defineProperty(window, 'location', {
        value: new URL('https://aclanthology.org/2023.wmt-1.41/'), configurable: true
      })
      document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/acl-paper-metadata.html', 'utf8')
    })

    it('keeps abstract links and excludes authors and citations through smart fallback', () => {
      const decisions = collectTranslationTargets(document.body, {
        mode: 'full', scope: 'smart', contentRoot: document.body, grabOptions: { siteCompatMode: 'full' }
      }, { fallback: true, includeSupplemental: false })
      const targets = decisions.map(decision => decision.target)
      expect(targets.filter(target => target.contains(document.getElementById('paper-title')))).toHaveLength(1)
      expect(targets.filter(target => target.contains(document.getElementById('abstract-link')))).toHaveLength(1)
      expect(targets.some(target => target.contains(document.getElementById('citation-title')))).toBe(false)
      const text = targets.map(getTranslatableText).join(' ')
      expect(text).toContain('Abstract')
      expect(text).not.toContain('Alex Morgan')
      expect(text).not.toContain('Anthology ID')
    })

    it('retains authors and citations in explicit full-page mode', () => {
      const targets = resolveAutoTranslateTarget('full').nodes
      expect(targets.some(target => target.contains(document.getElementById('citation-title')))).toBe(true)
      expect(targets.map(getTranslatableText).join(' ')).toContain('Alex Morgan')
    })

    it('keeps the same markup outside ACL under the ordinary smart rules', () => {
      Object.defineProperty(window, 'location', {
        value: new URL('https://example.test/paper'), configurable: true
      })
      const text = resolveAutoTranslateTarget('smart').nodes.map(getTranslatableText).join(' ')
      expect(text).toContain('Alex Morgan')
    })

    it('keeps dynamically added abstract text while ignoring a citation update', () => {
      const initial = resolveAutoTranslateTarget('smart')
      document.getElementById('paper-metadata')!.insertAdjacentHTML('beforeend', '<dd id="new-citation"><a href="/new/">A new bibliographic record</a></dd>')
      const citation = document.getElementById('new-citation')!
      expect(collectDynamicTranslationNodes(citation, initial.contentRoot, 'smart', initial.grabOptions)).toEqual([])
      document.querySelector('.acl-abstract')!.insertAdjacentHTML('beforeend', '<p id="abstract-update">This additional paragraph reports a new result from the experiment. The authors verified the measurement separately.</p>')
      const paragraph = document.getElementById('abstract-update')!
      expect(collectDynamicTranslationNodes(paragraph, initial.contentRoot, 'smart', initial.grabOptions)).toContain(paragraph)
    })
  })

  describe('Decrypt article header metadata', () => {
    beforeEach(() => {
      Object.defineProperty(window, 'location', {
        value: new URL('https://decrypt.co/123456/example-article'), configurable: true
      })
      document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/decrypt-header-metadata.html', 'utf8')
    })

    it.each([false, true])('keeps names in smart fallback with grouped bylines: %s', grouped => {
      if (grouped) {
        const byline = document.getElementById('byline')!
        const wrapper = document.createElement('span')
        byline.before(wrapper)
        wrapper.append(byline, document.getElementById('editor-row')!)
      }
      const targets = collectTranslationTargets(document.body, {
        scope: 'smart', mode: 'full', contentRoot: document.body, grabOptions: { siteCompatMode: 'full' }
      }, { fallback: true, includeSupplemental: false }).map(decision => decision.target)
      expect(targets).toContain(document.getElementById('author'))
      expect(targets).toContain(document.getElementById('editor'))
      expect(targets).toContain(document.getElementById('explanatory-caption'))
      const text = targets.map(getTranslatableText).join(' ')
      for (const excluded of ['By Alex Morgan', 'Edited by Kai Rivera', '12 min read']) expect(text).not.toContain(excluded)
      expect(targets).not.toContain(document.getElementById('image-credit'))
    })

    it('collects inserted byline names without collecting their metadata labels', () => {
      const header = document.getElementById('article-header')!
      const fields = header.querySelector('#byline')!.parentElement!
      fields.remove()
      const initial = resolveAutoTranslateTarget('smart')
      header.append(fields)
      for (const siteCompatMode of ['smart', 'full'] as const) {
        for (const root of [fields, fields.querySelector('#byline')!, fields.querySelector('#author-row')!, fields.querySelector('#author')!]) {
          const targets = collectDynamicTranslationNodes(root, initial.contentRoot, 'smart', { ...initial.grabOptions, siteCompatMode })
          expect(targets.map(target => target.id), siteCompatMode + ' / ' + (root.id || 'metadata fields')).toContain('author')
          const text = targets.map(getTranslatableText).join(' ')
          for (const excluded of ['By Alex Morgan', 'Edited by Kai Rivera', '12 min read']) expect(text).not.toContain(excluded)
        }
      }
      expect(collectDynamicTranslationNodes(fields.querySelector('#read-time')!, initial.contentRoot, 'smart', initial.grabOptions)).toEqual([])
      expect(collectDynamicTranslationNodes(header.querySelector('#image-credit')!, initial.contentRoot, 'smart', initial.grabOptions)).toEqual([])
    })

    it('retains visible header metadata in explicit full-page mode', () => {
      const targets = resolveAutoTranslateTarget('full').nodes
      expect(targets.some(target => target.contains(document.getElementById('image-credit')))).toBe(true)
      const text = targets.map(getTranslatableText).join(' ')
      for (const expected of ['By Alex Morgan', 'Edited by Kai Rivera', '12 min read', 'Image created by Decrypt using AI']) {
        expect(text).toContain(expected)
      }
    })

    it.each(['nav', 'footer'])('keeps Decrypt byline expansion out of dynamic %s updates', tag => {
      const region = document.createElement(tag)
      region.innerHTML = '<span>New interface text</span>'
      document.querySelector('main')!.append(region)
      const contentRoot = document.querySelector('.post-content')!
      expect(collectDynamicTranslationNodes(region.firstElementChild!, contentRoot, 'smart', { siteCompatMode: 'smart' })).toEqual([])
    })
  })

  it('skips dynamically inserted Asterisk article footer modules while retaining new article prose', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://asteriskmag.com/issues/15/a-different-article'), configurable: true
    })
    document.body.innerHTML = '<main class="post essay"><section class="content"><p>This article explains the evidence in complete sentences. Additional findings are discussed below.</p></section></main>'
    const initial = resolveAutoTranslateTarget('smart')
    const root = document.querySelector('main')!
    root.insertAdjacentHTML('beforeend', '<section class="prev_next"><a id="previous-article"><strong id="previous-label">Previous</strong>Another detailed article about scientific research</a></section><section class="seealso"><h2 id="related-title">Further Reading</h2></section>')
    for (const node of root.querySelectorAll('section.prev_next, section.seealso, #previous-article, #previous-label, #related-title')) {
      expect(collectDynamicTranslationNodes(node, initial.contentRoot, 'smart', initial.grabOptions)).toEqual([])
    }
    document.querySelector('.content')!.insertAdjacentHTML('beforeend', '<p id="new-prose">This new paragraph explains the experimental method in full. It remains part of the article rather than a navigation module.</p>')
    const prose = document.getElementById('new-prose')!
    expect(collectDynamicTranslationNodes(prose, initial.contentRoot, 'smart', initial.grabOptions)).toContain(prose)
  })

  it('skips Asterisk dynamic progress chapter navigation while keeping article headings', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://asteriskmag.com/issues/14/the-mystery-in-the-medicine-cabinet'),
      configurable: true
    })
    document.body.innerHTML = `
      <main id="article-root" class="post essay">
        <div id="progress">
          <div class="chapter-indicators">
            <a id="chapter-link" class="progress-bookmark chaptermark" href="#how-does-ibuprofen-work">
              <div class="dot"></div>
              <div class="text"><span id="chapter-span">How does ibuprofen work?</span></div>
            </a>
          </div>
          <div class="markers"></div>
        </div>
        <section class="opener">
          <h1 id="title">The Mystery in the Medicine Cabinet</h1>
          <h2 id="author">Dynomight</h2>
        </section>
        <section class="content" id="rangyscope">
          <div class="intro">
            <p id="subtitle">Acetaminophen, ibuprofen, and what doctors probably want you to know.</p>
          </div>
          <div class="content-blocks">
            <div class="heading">
              <h2 id="how-does-ibuprofen-work">How does ibuprofen work?</h2>
            </div>
            <div class="text">
              <p id="paragraph">Ibuprofen inhibits the Cyclooxygenase enzyme, which leads to less physical inflammation and thus less pain.</p>
            </div>
          </div>
        </section>
      </main>
    `

    const target = resolveAutoTranslateTarget('smart')
    const ids = target.nodes.map((node) => node.id)

    expect(ids).toContain('title')
    expect(ids).toContain('how-does-ibuprofen-work')
    expect(ids).toContain('paragraph')
    expect(ids).not.toContain('chapter-link')
    expect(ids).not.toContain('chapter-span')

    const dynamicNodes = collectDynamicTranslationNodes(
      document.querySelector('#chapter-link')!,
      document.querySelector('#article-root')!,
      'smart',
      { siteCompatMode: 'smart' }
    )

    expect(dynamicNodes).toEqual([])
  })

  it('collects an untranslated Asterisk paragraph after a bilingual sibling', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://asteriskmag.com/issues/14/the-mystery-in-the-medicine-cabinet'),
      configurable: true
    })
    document.body.innerHTML = `
      <main id="article-root" class="post essay">
        <section class="content" id="rangyscope">
          <div class="content-blocks">
            <div id="medicine-text" class="text">
              <p id="ibuprofen" data-fr-node-id="fr-node-18" data-fr-translated="true" class="only-translate-bilingual">
                Ibuprofen inhibits the Cyclooxygenase (COX) enzyme. This in turn inhibits the formation of
                <a href="https://www.ncbi.nlm.nih.gov/books/NBK542299/">messenger molecules</a>
                involved in inflammation, which leads to less physical inflammation and thus less pain.
                <span class="only-translate-bilingual-content fluent-display-bold">布洛芬抑制环氧合酶，从而减轻疼痛。</span>
              </p>
              <p id="nsaid-paragraph">
                The same story is true for almost all over-the-counter painkillers, which is why they’re almost all
                considered “non-steroidal anti-inflammatory drugs,” or NSAIDs. This includes ibuprofen, aspirin,
                naproxen (Aleve), and a long list of <a href="https://www.drugs.com/drug-class/nonsteroidal-anti-inflammatory-agents.html">related drugs</a>.
                But it does not include acetaminophen.
              </p>
            </div>
          </div>
        </section>
      </main>
    `

    const nodes = collectDynamicTranslationNodes(
      document.querySelector('#medicine-text')!,
      document.querySelector('#rangyscope')!,
      'smart',
      { siteCompatMode: 'smart' }
    )

    expect(nodes.map(node => node.id)).toContain('nsaid-paragraph')
    expect(nodes.map(node => node.id)).not.toContain('ibuprofen')
  })

  it('skips dynamically mounted Hugging Face blog upvote controls', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://huggingface.co/blog/ServiceNow/mosaicleaks'),
      configurable: true
    })
    document.body.innerHTML = `
      <main id="page-root">
        <div class="blog-content prose">
          <h1 id="article-title">MosaicLeaks: Can your research agent keep a secret?</h1>
          <p id="summary">
            Deep research agents increasingly combine private local documents with external tools like web retrieval,
            creating a privacy risk that external queries may leak sensitive information.
          </p>
        </div>
        <aside id="upvote-rail">
          <div id="upvote-control" class="SVELTE_HYDRATER contents" data-target="UpvoteControl">
            <div class="flex flex-wrap items-center gap-2.5 pt-1 lg:sticky lg:top-8">
              <a href="/login?next=%2Fblog%2FServiceNow%2Fmosaicleaks" class="self-start">
                <div id="upvote-button" class="shadow-alternate group flex h-9 cursor-pointer select-none items-center gap-2 rounded-lg border">
                  Upvote
                  <div id="upvote-count" class="font-semibold text-orange-500">12</div>
                </div>
              </a>
              <ul id="upvoter-list" class="flex items-center text-gray-600 flex-row text-base">
                <li title="victor"><a href="/victor"><img alt="" src="/avatars/victor.svg"></a></li>
              </ul>
            </div>
          </div>
        </aside>
      </main>
    `

    const nodes = collectDynamicTranslationNodes(
      document.querySelector('#upvote-control')!,
      document.querySelector('#page-root')!,
      'smart',
      { siteCompatMode: 'smart' }
    )

    expect(nodes).toEqual([])
  })

  it('skips dynamically rescanned GitHub link-button wrappers', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://github.com/HKUDS/nanobot/security'),
      configurable: true
    })
    document.body.innerHTML = `
      <main>
        <div class="Subhead">
          <h1>Security</h1>
          <div id="report-action" class="Subhead-actions" data-view-component="true">
            <a class="Button--primary Button--medium Button" data-view-component="true" href="/HKUDS/nanobot/security/advisories/new">
              <span class="Button-content"><span class="Button-label">Report a vulnerability</span></span>
            </a>
          </div>
        </div>
        <article id="security-policy" class="markdown-body">
          <h1>Security Policy</h1>
          <p>Report security vulnerabilities privately to the repository maintainers.</p>
        </article>
      </main>
    `

    const dynamicNodes = collectDynamicTranslationNodes(
      document.querySelector('#report-action')!,
      document.querySelector('#security-policy')!,
      'smart',
      { siteCompatMode: 'smart' }
    )

    expect(dynamicNodes).toEqual([])
  })

  describe('manual page opt-out and visible translation status', () => {
    class VisibleObserver {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback([{ target, isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      unobserve() {}
      disconnect() {}
    }

    const protectedCopy = [
      'Leave this region untranslated.', 'Leave this inline label unchanged.',
      'Private draft.', 'Private editable body.', 'Private CSS-hidden text.',
      'Leave this class-protected text unchanged.'
    ]

    function setup() {
      document.documentElement.setAttribute('translate', 'no')
      document.body.innerHTML = `
        <main>
          <h1>A public questionnaire</h1>
          <p id="intro">Please read the survey instructions. <span translate="no">${protectedCopy[1]}</span> <span style="display:none">${protectedCopy[4]}</span></p>
          <p translate="no">${protectedCopy[0]}</p>
          <p class="notranslate">${protectedCopy[5]}</p>
          <form>
            <fieldset><legend>How satisfied are you with this service?</legend>
              <input id="rating" type="radio" checked><label for="rating">Very satisfied</label>
              <textarea id="draft">${protectedCopy[2]}</textarea>
              <div contenteditable="true">${protectedCopy[3]}</div>
            </fieldset>
          </form>
        </main>`
      vi.stubGlobal('IntersectionObserver', VisibleObserver)
      vi.stubGlobal('MutationObserver', realMutationObserver)
    }

    function cleanup() {
      restoreOriginalContent()
      document.documentElement.removeAttribute('translate')
      document.documentElement.classList.remove('notranslate')
      vi.unstubAllGlobals()
    }

    it.each([1, 0])('keeps local protections in manual full-page mode and expires on restore (display %s)', async display => {
      setup()
      mockConfig.display = display
      vi.mocked(translateText).mockImplementation(async text => text.replace(/[a-zA-Z][a-zA-Z ]+/g, part =>
        part.includes('ONLY') || part.includes('TRANSLATE') || part.includes('INLINE') || part.includes('SLOT') ? part : '测试译文'))
      try {
        autoTranslateEnglishPage('full')
        await vi.waitFor(() => expect(readPageTranslationStatus()).toEqual({ phase: 'empty', source: 'auto', reason: 'page-opt-out' }))
        expect(translateText).not.toHaveBeenCalled()

        autoTranslateEnglishPage('full', true)
        await vi.waitFor(() => {
          expect(readPageTranslationStatus()).toEqual({ phase: 'translated' })
          expect(document.querySelector('legend')?.textContent).toContain('测试译文')
        })
        expect(document.querySelector('label')?.textContent).toContain('测试译文')
        expect((document.querySelector('#rating') as HTMLInputElement).checked).toBe(true)
        expect((document.querySelector('#draft') as HTMLTextAreaElement).value).toBe('Private draft.')
        expect(document.querySelector('[contenteditable]')?.textContent).toBe(protectedCopy[3])
        for (const copy of protectedCopy) {
          expect(vi.mocked(translateText).mock.calls.some(([text]) => text.includes(copy))).toBe(false)
          expect(document.body.textContent).toContain(copy)
        }
        expect(document.documentElement.getAttribute('translate')).toBe('no')

        const late = document.createElement('p')
        late.textContent = 'A new public survey note.'
        document.querySelector('main')!.append(late)
        await vi.waitFor(() => expect(late.textContent).toContain('测试译文'), { timeout: 1500 })

        restoreOriginalContent()
        vi.mocked(translateText).mockClear()
        autoTranslateEnglishPage('full')
        await vi.waitFor(() => expect(readPageTranslationStatus()).toEqual({ phase: 'empty', source: 'auto', reason: 'page-opt-out' }))
        expect(translateText).not.toHaveBeenCalled()
        expect(late.textContent).toBe('A new public survey note.')
      } finally { cleanup() }
    })

    it('only overrides the document element and keeps the selected smart scope', async () => {
      setup()
      const root = document.documentElement
      try {
        document.body.setAttribute('translate', 'no')
        expect((await resolveAutoTranslationTargetAsync('full', { allowedPageTranslateRoot: root })).nodes).toEqual([])
        document.body.removeAttribute('translate')
        root.classList.add('notranslate')
        expect((await resolveAutoTranslationTargetAsync('full', { allowedPageTranslateRoot: root })).nodes).toEqual([])
        root.classList.remove('notranslate')
        const result = await resolveAutoTranslationTargetAsync('smart', { allowedPageTranslateRoot: root })
        expect(result.nodes.some(node => node.matches('h1, #intro'))).toBe(true)
        expect(result.nodes.some(node => node.closest('form'))).toBe(false)
        expect(root.getAttribute('translate')).toBe('no')
      } finally {
        document.body.removeAttribute('translate')
        cleanup()
      }
    })

    it.each(['visible', 'unchanged', 'failed'])('reports status based on what reached the DOM (%s)', async outcome => {
      setup()
      document.documentElement.removeAttribute('translate')
      document.body.innerHTML = '<p id="copy">This is a line of English content.</p>'
      let finish!: () => void
      vi.mocked(translateText).mockImplementation(text => new Promise((resolve, reject) => {
        finish = () => outcome === 'failed' ? reject(new Error('provider down'))
          : resolve(outcome === 'visible' ? '这是测试译文。' : text)
      }))
      try {
        autoTranslateEnglishPage('full', true)
        await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
        expect(document.getElementById('copy')?.hasAttribute(TRANSLATED_ATTR)).toBe(true)
        expect(readPageTranslationStatus()).toEqual({ phase: 'pending', source: 'manual' })
        finish()
        await vi.waitFor(() => expect(readPageTranslationStatus()).toEqual(outcome === 'visible' ? { phase: 'translated' }
          : outcome === 'failed' ? { phase: 'failed', source: 'manual' } : { phase: 'empty', source: 'manual', reason: 'no-output' }))
        expect(Boolean(document.querySelector(`.${BILINGUAL_CONTENT_CLASS}`))).toBe(outcome === 'visible')
      } finally { cleanup() }
    })

    it('keeps the guarded page options and status after retrying a provider failure', async () => {
      setup()
      document.body.innerHTML = '<p id="retry">Please answer this question. <span translate="no">Local protected text</span></p>'
      vi.mocked(translateText).mockRejectedValueOnce(new Error('temporary provider failure')).mockResolvedValue('这是重试后显示的译文。')
      try {
        autoTranslateEnglishPage('full', true)
        await vi.waitFor(() => expect(readPageTranslationStatus()).toEqual({ phase: 'failed', source: 'manual' }))
        const [, , , retry] = mockInsertFailedTip.mock.calls[0]!
        expect(retry).toBeTypeOf('function')
        retry()
        await vi.waitFor(() => expect(readPageTranslationStatus()).toEqual({ phase: 'translated' }))
        expect(document.getElementById('retry')?.textContent).toContain('这是重试后显示的译文。')
        expect(vi.mocked(translateText).mock.calls).toHaveLength(2)
        expect(vi.mocked(translateText).mock.calls.every(([text]) => !text.includes('Local protected text'))).toBe(true)
        restoreOriginalContent()
        retry()
        expect(vi.mocked(translateText).mock.calls).toHaveLength(2)
      } finally { cleanup() }
    })

    it('pauses the page once when rate limited and continues only with untranslated text', async () => {
      setup()
      document.documentElement.removeAttribute('translate')
      document.body.innerHTML = '<p id="a">The first public paragraph.</p><p id="b">The second public paragraph.</p><p id="c">The third public paragraph.</p>'
      vi.mocked(translateText).mockImplementation(async text => {
        if (text.includes('first')) return '第一段译文。'
        throw new Error('Translation failed: 429 Too Many Requests Retry-After: 30')
      })
      const notice = () => document.getElementById(RATE_LIMIT_NOTICE_ID)?.shadowRoot
      try {
        autoTranslateEnglishPage('full', true)
        await vi.waitFor(() => expect(notice()).toBeTruthy())
        expect(document.querySelectorAll(`#${RATE_LIMIT_NOTICE_ID}`)).toHaveLength(1)
        expect(notice()!.textContent).toContain('30')
        expect(mockInsertFailedTip).not.toHaveBeenCalled()
        await vi.waitFor(() => expect(readPageTranslationStatus()).toEqual({ phase: 'translated' }))
        expect(document.getElementById('b')!.hasAttribute(TRANSLATED_ATTR)).toBe(false)
        expect(document.getElementById('b')!.textContent).toBe('The second public paragraph.')

        vi.mocked(translateText).mockClear()
        vi.mocked(translateText).mockResolvedValue('其余译文。')
        notice()!.querySelector<HTMLElement>('.continue')!.click()
        expect(notice()).toBeFalsy()
        await vi.waitFor(() => expect(document.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}`)).toHaveLength(3))
        expect(vi.mocked(translateText).mock.calls.map(([text]) => text).sort()).toEqual([
          'The second public paragraph.', 'The third public paragraph.',
        ])
        expect(document.getElementById('a')!.textContent).toContain('第一段译文。')
      } finally { cleanup() }
    })

    it('reports a paused page and removes the notice when translation is restored', async () => {
      setup()
      document.documentElement.removeAttribute('translate')
      document.body.innerHTML = '<p>The only public paragraph.</p>'
      vi.mocked(translateText).mockRejectedValue(new Error('Translation failed: 429 Too Many Requests'))
      try {
        autoTranslateEnglishPage('full', true)
        await vi.waitFor(() => expect(readPageTranslationStatus())
          .toEqual({ phase: 'failed', source: 'manual', reason: 'rate-limit' }))
        restoreOriginalContent()
        expect(document.getElementById(RATE_LIMIT_NOTICE_ID)).toBeNull()
      } finally { cleanup() }
    })

    it('drops in-flight results when an automatic run encounters a late root opt-out', async () => {
      setup()
      document.documentElement.removeAttribute('translate')
      document.body.innerHTML = '<p>Answer this public question.</p>'
      let resolve!: (text: string) => void
      vi.mocked(translateText).mockImplementation(() => new Promise(done => { resolve = done }))
      try {
        autoTranslateEnglishPage('full')
        await vi.waitFor(() => expect(resolve).toBeTypeOf('function'))
        document.documentElement.setAttribute('translate', 'no')
        resolve('不应显示这条译文。')
        await vi.waitFor(() => expect(readPageTranslationStatus()).toEqual({ phase: 'empty', source: 'auto', reason: 'page-opt-out' }))
        expect(document.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
        expect(translateText).toHaveBeenCalledTimes(1)
      } finally { cleanup() }
    })

    it('clears the success state after the only visible translation is removed', async () => {
      setup()
      document.body.innerHTML = '<p id="visible-copy">Answer this public question.</p>'
      vi.mocked(translateText).mockResolvedValue('请回答此问题。')
      try {
        autoTranslateEnglishPage('full', true)
        await vi.waitFor(() => expect(readPageTranslationStatus()).toEqual({ phase: 'translated' }))
        document.getElementById('visible-copy')!.remove()
        await vi.waitFor(() => expect(readPageTranslationStatus().phase).toBe('empty'))
      } finally { cleanup() }
    })
  })

  describe('Ziggit topic heading', () => {
    const url = 'https://ziggit.dev/t/a-compiler-question/12345/6?source=test#post_6'
    const title = 'A question about the Zig compiler'
    const mainTopic = () => document.querySelector<HTMLAnchorElement>('#main-topic')!
    const topicHeading = () => mainTopic().parentElement!
    class RecordingIntersectionObserver {
      static observed = new Set<Element>()
      static immediate = true
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        RecordingIntersectionObserver.observed.add(target)
        if (RecordingIntersectionObserver.immediate) {
          this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
        }
      }
      unobserve() {}
      disconnect() {}
    }
    const startSession = (immediate = true) => {
      RecordingIntersectionObserver.observed.clear()
      RecordingIntersectionObserver.immediate = immediate
      vi.stubGlobal('IntersectionObserver', RecordingIntersectionObserver)
      vi.stubGlobal('MutationObserver', realMutationObserver)
      vi.mocked(translateText).mockResolvedValue('关于 Zig 编译器的问题')
      autoTranslateEnglishPage('smart')
      return vi.waitFor(() => expect(RecordingIntersectionObserver.observed).toContain(document.getElementById('post-text')))
    }
    const titleRequests = () => vi.mocked(translateText).mock.calls.filter(([source]) => source === title).length
    beforeEach(() => {
      Object.defineProperty(window, 'location', { value: new URL(url), configurable: true })
      Object.defineProperty(document, 'location', { value: new URL(url), configurable: true })
      document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/ziggit-topic-heading.html', 'utf8')
    })

    it.each([
      ['link', 'aria-hidden', 'true'],
      ['topic', 'aria-hidden', 'true'],
      ['shell', 'aria-hidden', 'true'],
      ['heading', 'hidden', ''],
      ['heading', 'style', 'display:none'],
      ['heading', 'style', 'visibility:hidden'],
      ['shell', 'style', 'display:none'],
      ['link', 'translate', 'no'],
      ['link', 'href', '/t/a-different-question/54321'],
      ['link', 'href', 'https://example.com/t/a-compiler-question/12345'],
    ])('keeps protection on %s with %s=%s', (where, key, value) => {
      const element = { link: mainTopic(), heading: topicHeading(), topic: document.getElementById('topic-title')!, shell: document.getElementById('topic-shell')! }[where]!
      element.setAttribute(key, value)
      const result = resolveAutoTranslateTarget('smart')
      expect(result.nodes.some(node => node.contains(mainTopic()))).toBe(false)
      expect(result.nodes.some(node => node.contains(document.getElementById('sticky-topic')))).toBe(false)
    })

    it('keeps the regular ARIA visibility check for explicit full-page mode and other sites', () => {
      expect(resolveAutoTranslateTarget('full').nodes.some(node => node.contains(mainTopic()))).toBe(false)
      Object.defineProperty(window, 'location', { value: new URL('https://example.test/t/a-compiler-question/12345'), configurable: true })
      expect(resolveAutoTranslateTarget('smart').nodes.some(node => node.contains(mainTopic()))).toBe(false)
    })

    it('collects the heading once after insertion, from a link, heading, title container or topic shell', () => {
      const shell = document.getElementById('topic-shell')!
      shell.remove()
      const initial = resolveAutoTranslateTarget('smart')
      document.body.append(shell)
      for (const root of [mainTopic(), topicHeading(), document.getElementById('topic-title')!, shell]) {
        const nodes = collectDynamicTranslationNodes(root, initial.contentRoot, 'smart', initial.grabOptions)
        expect(nodes.filter(node => node.contains(mainTopic()))).toEqual([mainTopic()])
        expect(nodes.some(node => node.contains(document.getElementById('sticky-topic')))).toBe(false)
      }
      topicHeading().style.display = 'none'
      expect(collectDynamicTranslationNodes(topicHeading(), initial.contentRoot, 'smart', initial.grabOptions)).not.toContain(mainTopic())
      topicHeading().style.display = 'block'
      expect(collectDynamicTranslationNodes(topicHeading(), initial.contentRoot, 'smart', initial.grabOptions)).toContain(mainTopic())
    })

    it.each(['hidden', 'aria-hidden="true"', 'style="display:none"', 'translate="no"'])(
      'keeps the title exception from including protected descendant text (%s)', attribute => {
        mainTopic().innerHTML = `A visible heading<span ${attribute}>A protected label.</span>`
        expect(resolveAutoTranslateTarget('smart').nodes.some(node => node.contains(mainTopic()))).toBe(false)
      }
    )

    it('observes CSS restoration under the ARIA-hidden heading and translates it once as the sticky copy appears on scroll', async () => {
      const waitForScan = () => new Promise(resolve => setTimeout(resolve, 230))
      const heading = topicHeading()
      const sticky = document.querySelector<HTMLElement>('header.d-header')!
      heading.style.display = 'none'
      sticky.style.display = 'none'
      try {
        await startSession()
        heading.style.color = 'green'
        await waitForScan()
        expect(titleRequests()).toBe(0)
        heading.style.display = 'block'
        await vi.waitFor(() => {
          expect(titleRequests()).toBe(1)
          expect(heading.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}`)).toHaveLength(1)
        }, { timeout: 2000 })
        window.scrollTo(0, 500)
        sticky.style.display = 'block'
        await waitForScan()
        expect(titleRequests()).toBe(1)
        expect(sticky.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
        expect(heading.getAttribute('aria-hidden')).toBe('true')
      } finally { restoreOriginalContent(); vi.unstubAllGlobals() }
    })

    it.each(['data-topic-id', 'href'])('rescans when a valid topic identity is restored via %s', async attribute => {
      const node = attribute === 'href' ? mainTopic() : topicHeading()
      const original = node.getAttribute(attribute)!
      node.removeAttribute(attribute)
      try {
        await startSession()
        expect(titleRequests()).toBe(0)
        node.setAttribute(attribute, original)
        await vi.waitFor(() => expect(titleRequests()).toBe(1), { timeout: 2000 })
      } finally { restoreOriginalContent(); vi.unstubAllGlobals() }
    })

    it('rescans visible title markup after consecutive style changes on a nested span', async () => {
      mainTopic().innerHTML = `<span style="display:none">${title}</span>`
      const nested = mainTopic().querySelector('span')!
      try {
        await startSession()
        nested.style.color = 'blue'
        await new Promise(resolve => setTimeout(resolve, 220))
        expect(titleRequests()).toBe(0)
        nested.style.display = 'inline'
        await vi.waitFor(() => expect(titleRequests()).toBe(1), { timeout: 2000 })
      } finally { restoreOriginalContent(); vi.unstubAllGlobals() }
    })

    it.each(['hidden', 'href', 'reparent'])('discards a pending title response when the target changes %s', async change => {
      let finishTitle: ((value: string) => void) | undefined
      const target = mainTopic()
      try {
        const started = startSession()
        vi.mocked(translateText).mockImplementation(source => source === title
          ? new Promise<string>(resolve => { finishTitle = resolve })
          : Promise.resolve('帖子译文'))
        await started
        await vi.waitFor(() => expect(finishTitle).toBeTypeOf('function'))
        if (change === 'hidden') target.hidden = true
        else if (change === 'href') target.setAttribute('href', '/t/foreign-topic/54321')
        else document.querySelector('.header-title')!.append(target)
        finishTitle!('不应插入的译文')
        await vi.waitFor(() => expect(target.hasAttribute(TRANSLATED_ATTR)).toBe(false), { timeout: 2000 })
        expect(target.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
        expect(titleRequests()).toBe(1)
      } finally { restoreOriginalContent(); vi.unstubAllGlobals() }
    })

    it.each(['hidden', 'href'])('drops an offscreen title that changes %s before its queued request', async attribute => {
      const target = mainTopic()
      const original = target.getAttribute(attribute)
      try {
        await startSession(false)
        expect(RecordingIntersectionObserver.observed).toContain(target)
        target.setAttribute(attribute, attribute === 'hidden' ? '' : '/t/foreign-topic/54321')
        await vi.waitFor(() => expect(translateText).toHaveBeenCalled(), { timeout: 2500 })
        expect(titleRequests()).toBe(0)
        expect(target.hasAttribute(TRANSLATED_ATTR)).toBe(false)
        if (original === null) target.removeAttribute(attribute)
        else target.setAttribute(attribute, original)
        await vi.waitFor(() => expect(titleRequests()).toBe(1), { timeout: 2500 })
      } finally { restoreOriginalContent(); vi.unstubAllGlobals() }
    })
  })

  it('collects Ziggit reply paragraphs inserted outside the initial post content root', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://ziggit.dev/t/what-is-the-exact-semantic-of-export/15822'),
      configurable: true
    })
    document.body.innerHTML = `
      <section id="topic" class="topic-area">
        <div class="post-stream">
          <article id="post_1" class="boxed onscreen-post">
            <div class="post__body topic-body clearfix">
              <div class="post__regular regular post__contents contents">
                <div class="cooked">
                  <p id="intro" data-fr-translated="true" class="only-translate-bilingual">
                    Hi guys, in my understanding, <code>export</code> is used to expose a Zig function to c/c++ code.
                    <span class="only-translate-bilingual-content fluent-display-bold">translated intro</span>
                  </p>
                  <pre data-code-wrap="zig" class="codeblock-buttons"><code>pub export fn DllMain() bool { return true; }</code></pre>
                </div>
              </div>
            </div>
          </article>
          <article id="post_2" class="boxed onscreen-post">
            <div class="post__body topic-body clearfix">
              <div class="topic-meta-data">
                <span id="username" class="first username">vulpesx</span>
                <span id="time" class="relative-date">1h</span>
              </div>
              <div id="reply-contents" class="post__regular regular post__contents contents">
                <div class="cooked">
                  <p id="reply-point">That is the point of <code>export</code>, if you do not want it exported then do not <code>export</code> it</p>
                </div>
                <section class="post__menu-area post-menu-area clearfix">
                  <nav class="post-controls expanded">
                    <button id="like">like this post</button>
                  </nav>
                </section>
              </div>
            </div>
          </article>
        </div>
      </section>
    `

    const nodes = collectDynamicTranslationNodes(
      document.querySelector('#post_2')!,
      document.querySelector('#post_1')!,
      'smart',
      { siteCompatMode: 'smart' }
    )
    const ids = nodes.map(node => node.id)

    expect(ids).toContain('reply-point')
    expect(ids).not.toContain('username')
    expect(ids).not.toContain('time')
    expect(ids).not.toContain('like')
  })

  it('collects XDA comments inserted outside the initial article content root', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://www.xda-developers.com/story-notepad-plus-plus/'),
      configurable: true
    })
    document.body.innerHTML = `
      <main>
        <article>
          <section id="article-body" class="article-body">
            <p data-fr-translated="true">The already translated article body remains the smart content root.</p>
          </section>
        </article>
      </main>
      <footer class="article-footer">
        <div id="footer-threads" class="footer-threads">
          <div id="w-comment-feed" class="w-comments-feed">
            <ul id="comments-feed-list" class="comments-feed-list">
              <li id="new-comment" class="comments-feed-item">
                <div class="w-thread-author-usercards">
                  <span id="new-comment-author">Eric</span>
                </div>
                <div class="user-comment" data-is-comment="true">
                  <p id="new-comment-text">Awesome! I just donated. I use Notepad++.</p>
                </div>
                <div id="new-comment-date" class="user-date">2025-03-02 00:48:03</div>
                <div class="w-user-comment-footer-option">
                  <button id="new-comment-reply">Reply</button>
                  <button id="new-comment-copy">Copy</button>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </footer>
    `

    const nodes = collectDynamicTranslationNodes(
      document.querySelector('#new-comment')!,
      document.querySelector('#article-body')!,
      'smart',
      { siteCompatMode: 'smart' }
    )
    const ids = nodes.map(node => node.id)

    expect(ids).toContain('new-comment-text')
    expect(ids).not.toContain('new-comment-author')
    expect(ids).not.toContain('new-comment-date')
    expect(ids).not.toContain('new-comment-reply')
    expect(ids).not.toContain('new-comment-copy')
  })

  it('collects Substack comment paragraphs inserted outside the initial article content root', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://aakash.substack.com/p/why-jet-engines-arent-made-in-china'),
      configurable: true
    })
    document.body.innerHTML = `
      <main id="substack-post-page">
        <article id="post-body" class="post">
          <h1>Why Jet Engines Aren't Made In China</h1>
          <p data-fr-translated="true">Jet engines are a low-margin market focused on long-term reliability where manufacturing quality and consistency are paramount.</p>
        </article>
        <section id="discussion" class="single-post-section comments-section">
          <h4>Discussion about this post</h4>
          <div class="comment-list">
            <div class="comment-list-items">
              <div class="comment">
                <div id="comment-johnny" role="article" aria-label="Comment by Johnny Ducati" class="comment-content">
                  <div class="comment-meta">
                    <a href="https://substack.com/profile/johnny">Johnny Ducati</a>
                    <span>May 17</span>
                    <button type="button">Liked by Aakash Japi</button>
                  </div>
                  <div class="comment-body expanded">
                    <p id="johnny-first">When I was a young guy, I reconditioned fixtures to finish grind the root of turbine blades for General Electric.</p>
                    <p id="johnny-second">The blades and vanes themselves are like works of art, and the investment casting process leaves the internal passages incredibly slick.</p>
                  </div>
                  <div class="comment-actions">
                    <button id="johnny-like" type="button">Like (40)</button>
                    <button id="johnny-reply" type="button">Reply</button>
                    <a id="johnny-share" href="/share">Share</a>
                  </div>
                </div>
              </div>
              <div class="comment">
                <div id="comment-matthew" role="article" aria-label="Comment by Matthew Green" class="comment-content">
                  <div class="comment-meta">
                    <a href="https://substack.com/profile/matthew">Matthew Green</a>
                    <span>May 13</span>
                  </div>
                  <div class="comment-body expanded">
                    <p id="matthew-first">Ok, this is very interesting. I have some questions:</p>
                    <p id="matthew-second">You repeatedly say that China has failed but then proceed to say that they are about a decade behind.</p>
                  </div>
                  <div class="comment-actions">
                    <button id="matthew-reply" type="button">Reply</button>
                    <a id="matthew-share" href="/share">Share</a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    `

    const nodes = collectDynamicTranslationNodes(
      document.querySelector('#discussion')!,
      document.querySelector('#post-body')!,
      'smart',
      { siteCompatMode: 'smart' }
    )
    const ids = nodes.map(node => node.id)

    expect(ids).toContain('johnny-first')
    expect(ids).toContain('johnny-second')
    expect(ids).toContain('matthew-first')
    expect(ids).toContain('matthew-second')
    expect(ids).not.toContain('comment-johnny')
    expect(ids).not.toContain('comment-matthew')
    expect(ids).not.toContain('johnny-like')
    expect(ids).not.toContain('johnny-reply')
    expect(ids).not.toContain('johnny-share')
    expect(ids).not.toContain('matthew-reply')
    expect(ids).not.toContain('matthew-share')
  })

  it('collects Substack restack paragraphs after switching discussion tabs', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://aakash.substack.com/p/why-jet-engines-arent-made-in-china'),
      configurable: true
    })
    document.body.innerHTML = `
      <main id="substack-post-page">
        <article id="post-body" class="post">
          <h1>Why Jet Engines Aren't Made In China</h1>
          <p data-fr-translated="true">Jet engines are a low-margin market focused on long-term reliability where manufacturing quality and consistency are paramount.</p>
        </article>
        <section id="discussion" class="single-post-section comments-section">
          <h4>Discussion about this post</h4>
          <div class="tab-list">
            <button type="button">Comments</button>
            <button type="button">Restacks</button>
          </div>
          <div id="restacks-panel" class="restacks-list">
            <article id="restack-noah" class="restack-item">
              <div class="restack-meta">
                <a href="https://www.noahpinion.blog/">Noah Smith</a>
                <span>Jun 1</span>
                <button id="noah-subscribe" type="button">Subscribe</button>
              </div>
              <div class="restack-body">
                <p id="noah-first">An underrated reason for the success of Chinese technology policy is that a lot of their best technology is just the Electric Tech Stack.</p>
                <p id="noah-second">The Electric Tech Stack is what Western nations are missing.</p>
              </div>
              <div class="restack-actions">
                <button id="noah-like" type="button">38</button>
                <button id="noah-reply" type="button">2</button>
                <button id="noah-repost" type="button">4</button>
                <button id="noah-share" type="button">Share</button>
              </div>
            </article>
            <article id="restack-aakash" class="restack-item">
              <div class="restack-meta">
                <a href="https://aakash.substack.com/">Aakash Japi</a>
                <span>2d</span>
                <button id="aakash-subscribe" type="button">Subscribe</button>
              </div>
              <div class="restack-body">
                <p id="aakash-first">Looks like a recruiter for Chinese aerospace is posting engineering jobs:</p>
                <p id="aakash-link">reddit.com/r/aerospace/...</p>
                <p id="aakash-second">They must have taken my article to heart.</p>
              </div>
              <div class="restack-actions">
                <button id="aakash-like" type="button">4</button>
                <button id="aakash-reply" type="button">1</button>
                <button id="aakash-repost" type="button">1</button>
                <button id="aakash-share" type="button">Share</button>
              </div>
            </article>
          </div>
        </section>
      </main>
    `

    const nodes = collectDynamicTranslationNodes(
      document.querySelector('#restacks-panel')!,
      document.querySelector('#post-body')!,
      'smart',
      { siteCompatMode: 'smart' }
    )
    const ids = nodes.map(node => node.id)

    expect(ids).toContain('noah-first')
    expect(ids).toContain('noah-second')
    expect(ids).toContain('aakash-first')
    expect(ids).toContain('aakash-second')
    expect(ids).not.toContain('aakash-link')
    expect(ids).not.toContain('restack-noah')
    expect(ids).not.toContain('restack-aakash')
    expect(ids).not.toContain('noah-subscribe')
    expect(ids).not.toContain('noah-like')
    expect(ids).not.toContain('noah-reply')
    expect(ids).not.toContain('noah-repost')
    expect(ids).not.toContain('noah-share')
    expect(ids).not.toContain('aakash-subscribe')
    expect(ids).not.toContain('aakash-like')
    expect(ids).not.toContain('aakash-reply')
    expect(ids).not.toContain('aakash-repost')
    expect(ids).not.toContain('aakash-share')
  })

  it('collects Substack note restacks when the comments-section wrapper is replaced', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://aakash.substack.com/p/why-jet-engines-arent-made-in-china'),
      configurable: true
    })
    document.body.innerHTML = `
      <main id="substack-post-page">
        <article id="post-body" class="post">
          <h1>Why Jet Engines Aren't Made In China</h1>
          <p data-fr-translated="true">Jet engines are a low-margin market focused on long-term reliability where manufacturing quality and consistency are paramount.</p>
        </article>
        <div id="discussion-shell" class="pencraft pc-display-flex pc-flexDirection-column pc-gap-16 pc-paddingTop-32 pc-paddingBottom-32 pc-reset">
          <h4>Discussion about this post</h4>
          <div class="pencraft pc-display-flex pc-flexDirection-column pc-position-relative pc-minWidth-0 pc-reset">
            <div class="pencraft pc-display-flex pc-gap-4 pc-padding-4 pc-reset" role="tablist">
              <button id="note-comments-tab" type="button" role="tab" aria-selected="false">Comments</button>
              <button id="note-restacks-tab" type="button" role="tab" aria-selected="true">Restacks</button>
            </div>
          </div>
          <div class="pencraft pc-display-flex pc-flexDirection-column pc-gap-16 pc-paddingTop-16 pc-reset container">
            <div class="pencraft pc-display-flex pc-flexDirection-column pc-gap-16 pc-reset">
              <div id="note-noah" role="article" aria-label="Note" class="pencraft pc-display-flex pc-flexDirection-column pc-position-relative pc-reset feedItem-ONDKv3 feedItem-p_SCsv">
                <div class="pencraft pc-display-flex pc-flexDirection-column pc-reset pencraft pc-gap-8 pc-reset">
                  <div class="pencraft pc-gap-12 pc-reset pencraft pc-display-flex pc-flexDirection-column pc-reset feedUnit-NTpfyQ hasAvatar-XDSVUi">
                    <div class="pencraft pc-display-flex pc-gap-12 pc-alignItems-flex-start pc-reset">
                      <div class="pencraft pc-display-flex pc-flexDirection-column pc-gap-8 pc-minWidth-0 pc-reset flex-grow-rzmknG">
                        <div class="pencraft pc-display-flex pc-flexDirection-column pc-gap-12 pc-reset">
                          <div class="pencraft pc-display-flex pc-flexDirection-column pc-gap-4 pc-reset">
                            <div class="pencraft pc-display-flex pc-minWidth-0 pc-gap-8 pc-alignItems-center pc-justifyContent-space-between pc-reset">
                              <span id="note-noah-author">Noah Smith</span>
                              <button id="note-noah-subscribe" type="button">Subscribe</button>
                            </div>
                            <div class="pencraft pc-display-flex pc-flexDirection-column pc-gap-4 pc-position-relative pc-reset">
                              <div class="pencraft pc-display-flex pc-flexDirection-column pc-reset feedCommentBody-UWho7S">
                                <div class="pencraft pc-reset color-primary-zABazT line-height-20-t4M0El font-text-qe4AeH size-15-Psle70 weight-regular-mUq6Gb reset-IxiVJZ feedCommentBodyInner-AOzMIC">
                                  <div class="ProseMirror FeedProseMirror">
                                    <p id="note-noah-first">An underrated reason for the success of Chinese technology policy is that a lot of their best technology is just the Electric Tech Stack.</p>
                                    <p id="note-noah-second">The Electric Tech Stack is what Western nations are missing.</p>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                          <div class="pencraft pc-display-flex pc-gap-16 pc-reset">
                            <button id="note-noah-like" type="button">38</button>
                            <button id="note-noah-reply" type="button">2</button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div id="note-aakash" role="article" aria-label="Note" class="pencraft pc-display-flex pc-flexDirection-column pc-position-relative pc-reset feedItem-ONDKv3 feedItem-p_SCsv">
                <div class="pencraft pc-display-flex pc-flexDirection-column pc-reset feedCommentBody-UWho7S">
                  <div class="pencraft pc-reset feedCommentBodyInner-AOzMIC">
                    <div class="ProseMirror FeedProseMirror">
                      <p id="note-aakash-first">Looks like a recruiter for Chinese aerospace is posting engineering jobs:</p>
                      <p id="note-aakash-link">reddit.com/r/aerospace/...</p>
                      <p id="note-aakash-second">They must have taken my article to heart.</p>
                    </div>
                  </div>
                </div>
                <button id="note-aakash-subscribe" type="button">Subscribe</button>
              </div>
            </div>
          </div>
        </div>
      </main>
    `

    const nodes = collectDynamicTranslationNodes(
      document.querySelector('#note-restacks-tab')!,
      document.querySelector('#post-body')!,
      'smart',
      { siteCompatMode: 'smart' }
    )
    const scanRoot = getDynamicTranslationScanRoot(
      document.querySelector('#note-restacks-tab')!,
      document.querySelector('#post-body')!,
      'smart',
      { siteCompatMode: 'smart' }
    )
    const ids = nodes.map(node => node.id)

    expect(scanRoot).toBe(document.querySelector('#discussion-shell'))
    expect(ids).toContain('note-noah-first')
    expect(ids).toContain('note-noah-second')
    expect(ids).toContain('note-aakash-first')
    expect(ids).toContain('note-aakash-second')
    expect(ids).not.toContain('note-aakash-link')
    expect(ids).not.toContain('note-noah')
    expect(ids).not.toContain('note-aakash')
    expect(ids).not.toContain('note-noah-author')
    expect(ids).not.toContain('note-noah-subscribe')
    expect(ids).not.toContain('note-noah-like')
    expect(ids).not.toContain('note-noah-reply')
    expect(ids).not.toContain('note-aakash-subscribe')
  })

  it('promotes Substack discussion tab mutations to scan visible comments and restacks', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://aakash.substack.com/p/why-jet-engines-arent-made-in-china'),
      configurable: true
    })
    document.body.innerHTML = `
      <main id="substack-post-page">
        <article id="post-body" class="post">
          <h1>Why Jet Engines Aren't Made In China</h1>
          <p data-fr-translated="true">Jet engines are a low-margin market focused on long-term reliability where manufacturing quality and consistency are paramount.</p>
        </article>
        <section id="discussion" class="post-comments">
          <h4>Discussion about this post</h4>
          <div class="tab-list" role="tablist">
            <button id="comments-tab" type="button" role="tab" aria-selected="true">Comments</button>
            <button id="restacks-tab" type="button" role="tab" aria-selected="false">Restacks</button>
          </div>
          <div class="comment-list">
            <div class="comment-list-items">
              <div class="comment">
                <div role="article" aria-label="Comment by Johnny Ducati" class="comment-content">
                  <div class="comment-meta">
                    <a href="https://substack.com/profile/johnny">Johnny Ducati</a>
                    <button id="comment-subscribe" type="button">Subscribe</button>
                  </div>
                  <div class="comment-body expanded">
                    <p id="tab-comment-first">The blades and vanes themselves are like works of art, and the investment casting process leaves the internal passages incredibly slick.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="restacks-list">
            <article class="restack-item">
              <div class="restack-meta">
                <a href="https://www.noahpinion.blog/">Noah Smith</a>
                <button id="restack-subscribe" type="button">Subscribe</button>
              </div>
              <div class="restack-body">
                <p id="tab-restack-first">An underrated reason for the success of Chinese technology policy is that a lot of their best technology is just the Electric Tech Stack.</p>
              </div>
            </article>
          </div>
        </section>
      </main>
    `

    const nodes = collectDynamicTranslationNodes(
      document.querySelector('#comments-tab')!,
      document.querySelector('#post-body')!,
      'smart',
      { siteCompatMode: 'smart' }
    )
    const scanRoot = getDynamicTranslationScanRoot(
      document.querySelector('#comments-tab')!,
      document.querySelector('#post-body')!,
      'smart',
      { siteCompatMode: 'smart' }
    )
    const ids = nodes.map(node => node.id)

    expect(scanRoot).toBe(document.querySelector('#discussion'))
    expect(ids).toContain('tab-comment-first')
    expect(ids).toContain('tab-restack-first')
    expect(ids).not.toContain('comment-subscribe')
    expect(ids).not.toContain('restack-subscribe')
  })

  it('collects visible Substack comments during the initial smart translation pass', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://aakash.substack.com/p/why-jet-engines-arent-made-in-china'),
      configurable: true
    })
    document.body.innerHTML = `
      <main id="substack-post-page">
        <article id="post-body" class="post">
          <h1 id="post-title">Why Jet Engines Aren't Made In China</h1>
          <p id="post-intro">Jet engines are a low-margin market focused on long-term reliability where manufacturing quality and consistency are paramount.</p>
          <p id="post-second">A high-pressure turbine blade in a modern jet engine is expected to sit in gas hotter than lava while sustaining a consistent centrifugal load.</p>
          <p id="post-third">Achieving these requirements has made it one of the most complex manufacturing outputs in the world, because materials, casting, cooling, inspection, and certification all interact.</p>
          <p id="post-fourth">Established manufacturers still only reach limited yield on the hardest components, and a new entrant would spend years learning process knowledge that cannot be read from a blueprint.</p>
        </article>
        <section id="discussion" class="post-comments">
          <h4>Discussion about this post</h4>
          <div class="tab-list" role="tablist">
            <button id="initial-comments-tab" type="button" role="tab" aria-selected="true">Comments</button>
            <button id="initial-restacks-tab" type="button" role="tab" aria-selected="false">Restacks</button>
          </div>
          <div class="comment-list">
            <div class="comment-list-items">
              <div class="comment">
                <div id="initial-comment-card" role="article" aria-label="Comment by Johnny Ducati" class="comment-content">
                  <div class="comment-meta">
                    <a href="https://substack.com/profile/johnny">Johnny Ducati</a>
                    <span>May 17</span>
                    <button id="initial-comment-subscribe" type="button">Subscribe</button>
                  </div>
                  <div class="comment-body expanded">
                    <p id="initial-comment-first">When I was a young guy, I reconditioned fixtures to finish grind the root of turbine blades for General Electric.</p>
                    <p id="initial-comment-second">The blades and vanes themselves are like works of art, and the investment casting process leaves the internal passages incredibly slick.</p>
                  </div>
                  <div class="comment-actions">
                    <button id="initial-comment-like" type="button">Like (40)</button>
                    <button id="initial-comment-reply" type="button">Reply</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    `

    const target = resolveAutoTranslateTarget('smart')
    const ids = target.nodes.map(node => node.id)

    expect(ids).toContain('post-title')
    expect(ids).toContain('initial-comment-first')
    expect(ids).toContain('initial-comment-second')
    expect(ids).not.toContain('initial-comment-card')
    expect(ids).not.toContain('initial-comment-subscribe')
    expect(ids).not.toContain('initial-comment-like')
    expect(ids).not.toContain('initial-comment-reply')
  })

  it('collects visible Substack comments from the current comments-section root', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://aakash.substack.com/p/why-jet-engines-arent-made-in-china'),
      configurable: true
    })
    document.body.innerHTML = `
      <div aria-label="Post" role="main" class="single-post-container">
        <div class="single-post">
          <article id="post-body" class="typography newsletter-post post">
            <h1 id="real-post-title" class="post-title published">Why Jet Engines Aren't Made In China</h1>
            <div class="available-content">
              <div class="body markup">
                <p id="real-post-intro">Jet engines are a low-margin market focused on long-term reliability where manufacturing quality and consistency are paramount.</p>
                <p id="real-post-second">A high-pressure turbine blade in a modern jet engine is expected to sit in gas hotter than lava while sustaining a consistent centrifugal load.</p>
                <p id="real-post-third">Achieving these requirements has made it one of the most complex manufacturing outputs in the world, because materials, casting, cooling, inspection, and certification all interact.</p>
                <p id="real-post-fourth">Established manufacturers still only reach limited yield on the hardest components, and a new entrant would spend years learning process knowledge that cannot be read from a blueprint.</p>
              </div>
            </div>
          </article>
          <div class="pencraft pc-display-flex pc-flexDirection-column pc-gap-16 pc-paddingTop-32 pc-paddingBottom-32 pc-reset">
            <h4>Discussion about this post</h4>
            <div class="pencraft pc-display-flex pc-flexDirection-column pc-position-relative pc-minWidth-0 pc-reset bg-primary-zk6FDl outline-detail-vcQLyr pc-borderRadius-sm overflow-hidden-WdpwT6">
              <button id="real-comments-tab" type="button" class="pencraft segment-j4TeZ4">Comments</button>
              <button id="real-restacks-tab" type="button" class="pencraft segment-j4TeZ4">Restacks</button>
            </div>
            <div id="real-discussion" class="single-post-section comments-section">
              <div class="comment-list post-page-root-comment-list">
                <div class="comment-list-items">
                  <div class="comment">
                    <div id="real-comment-card" class="pencraft pc-display-flex pc-gap-12 pc-paddingBottom-12 pc-reset comment-content">
                      <div class="pencraft pc-display-flex pc-flexDirection-column pc-reset flex-grow-rzmknG">
                        <div class="pencraft pc-display-flex pc-reset">
                          <span id="real-comment-author">Johnny Ducati</span>
                          <span id="real-comment-date">May 17</span>
                          <button id="real-comment-menu" type="button">More</button>
                        </div>
                        <div class="comment-body expanded">
                          <p id="real-comment-first">When I was a young guy, I reconditioned fixtures to finish grind the root of turbine blades for General Electric.</p>
                          <p id="real-comment-second">The blades and vanes themselves are like works of art, and the investment casting process leaves the internal passages incredibly slick.</p>
                        </div>
                        <div class="pencraft pc-display-flex pc-gap-16 pc-paddingTop-8 pc-justifyContent-flex-start pc-alignItems-center pc-reset comment-actions withShareButton-hQzuEn">
                          <a id="real-comment-like" href="/like">Like (40)</a>
                          <a id="real-comment-reply" href="/reply">Reply</a>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `

    const target = resolveAutoTranslateTarget('smart')
    const ids = target.nodes.map(node => node.id)

    expect(ids).toContain('real-post-title')
    expect(ids).toContain('real-comment-first')
    expect(ids).toContain('real-comment-second')
    expect(ids).not.toContain('real-comment-card')
    expect(ids).not.toContain('real-comment-author')
    expect(ids).not.toContain('real-comment-menu')
    expect(ids).not.toContain('real-comment-like')
    expect(ids).not.toContain('real-comment-reply')
  })

  it('collects newly revealed nodes from dynamic content regions', () => {
    document.body.innerHTML = `
      <main id="content-root">
        <article id="live-card">
          <p id="already-translated" data-fr-translated="true">Already translated paragraph.</p>
          <div id="expanded" class="is-expanded">
            <p id="revealed">This newly revealed paragraph should be translated after Read More expands the story.</p>
          </div>
        </article>
      </main>
    `

    const nodes = collectDynamicTranslationNodes(
      document.querySelector('#expanded')!,
      document.querySelector('#content-root')!,
      'smart',
      { siteCompatMode: 'smart' }
    )
    const ids = nodes.map(node => node.id)

    expect(ids).toContain('revealed')
    expect(ids).not.toContain('already-translated')
  })

  it('collects a node when the dynamic mutation target is the revealed paragraph itself', () => {
    document.body.innerHTML = `
      <main id="content-root">
        <article id="live-card">
          <p id="revealed">This paragraph had aria-hidden removed by a Read More interaction and should be observed.</p>
        </article>
      </main>
    `

    const nodes = collectDynamicTranslationNodes(
      document.querySelector('#revealed')!,
      document.querySelector('#content-root')!,
      'smart',
      { siteCompatMode: 'smart' }
    )

    expect(nodes.map(node => node.id)).toContain('revealed')
  })

  it('does not expand site profiles for dynamic roots already inside the smart content root', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://aakash.substack.com/p/why-jet-engines-arent-made-in-china'),
      configurable: true
    })
    document.body.innerHTML = `
      <main id="content-root">
        <article id="article">
          <p id="dynamic-readable">This newly inserted article paragraph already lives inside the smart content root and should not need profile expansion.</p>
        </article>
      </main>
    `

    const originalQuerySelectorAll = Element.prototype.querySelectorAll
    let profileExpansionQueries = 0
    Element.prototype.querySelectorAll = function querySelectorAllWithProfileCounter(this: Element, selectors: string) {
      if (selectors.includes('feedCommentBody')) profileExpansionQueries++
      return originalQuerySelectorAll.call(this, selectors)
    } as typeof Element.prototype.querySelectorAll

    try {
      const scanRoot = getDynamicTranslationScanRoot(
        document.querySelector('#dynamic-readable')!,
        document.querySelector('#content-root')!,
        'smart',
        { siteCompatMode: 'smart' }
      )

      expect(scanRoot).toBe(document.querySelector('#dynamic-readable'))
      expect(profileExpansionQueries).toBe(0)
    } finally {
      Element.prototype.querySelectorAll = originalQuerySelectorAll
    }
  })

  it('ignores dynamic nodes outside smart content root', () => {
    document.body.innerHTML = `
      <main id="content-root">
        <p id="inside">Readable article paragraph.</p>
      </main>
      <aside id="outside">
        <p id="outside-text">Sidebar text should not be picked up by smart dynamic scans.</p>
      </aside>
    `

    const nodes = collectDynamicTranslationNodes(
      document.querySelector('#outside')!,
      document.querySelector('#content-root')!,
      'smart',
      { siteCompatMode: 'smart' }
    )

    expect(nodes).toHaveLength(0)
  })

  it.each([
    { url: 'https://reading-blocks.example/', insideRoot: false },
    { url: 'https://teapaw.org/', insideRoot: false },
    { url: 'https://teapaw.org/', insideRoot: true }
  ])('collects an inserted reading note on $url (inside root: $insideRoot)', ({ url, insideRoot }) => {
    Object.defineProperty(window, 'location', {
      value: new URL(url),
      configurable: true
    })
    document.body.innerHTML = '<main id="reading-root"><p>The current article describes how the new system handles incoming requests.</p></main>'
    const contentRoot = document.querySelector('#reading-root')!
    const note = document.createElement('aside')
    note.innerHTML = `
      <strong id="new-note-title">Compatibility note</strong>
      <div><p id="new-note-body">Older clients can continue using the same configuration because the migration preserves existing connection settings.</p></div>
      <button id="new-note-button">Dismiss</button>
    `
    const container = insideRoot ? contentRoot : document.body
    container.append(note)

    const nodes = collectDynamicTranslationNodes(note, contentRoot, 'smart', {
      siteCompatMode: 'smart',
      scanContext: createScanContext()
    })
    expect(nodes.map(node => node.id)).toEqual(['new-note-title', 'new-note-body'])

    const title = note.querySelector('#new-note-title')!
    title.setAttribute('data-fr-translated', 'true')
    note.querySelector('#new-note-body')!.setAttribute('data-fr-translated', 'true')
    const translation = document.createElement('span')
    translation.className = BILINGUAL_CONTENT_CLASS
    translation.textContent = '兼容性说明。'.repeat(20)
    title.append(translation)
    const followUp = document.createElement('p')
    followUp.textContent = 'The same connection settings also remain available when an administrator reinstalls the service.'
    note.append(followUp)

    expect(collectDynamicTranslationNodes(followUp, contentRoot, 'smart', {
      siteCompatMode: 'smart',
      scanContext: createScanContext()
    })).toEqual([followUp])
  })

  it('drops batched dynamic UI outside the smart content root before deep scanning', () => {
    const scanContext = createScanContext()
    document.body.innerHTML = `
      <main id="content-root">
        <article>
          <p id="inside">Readable article paragraph with enough detail to remain the main translation target.</p>
        </article>
      </main>
      <aside id="ui-batch" class="sidebar toolbar related recommended">
        ${Array.from({ length: 120 }, (_, index) => `<button id="ui-${index}">Open</button>`).join('')}
      </aside>
    `

    const uiBatch = document.querySelector('#ui-batch')!
    const scanRoot = getDynamicTranslationScanRoot(
      uiBatch,
      document.querySelector('#content-root')!,
      'smart',
      { siteCompatMode: 'smart', scanContext }
    )
    const nodes = collectDynamicTranslationNodes(
      uiBatch,
      document.querySelector('#content-root')!,
      'smart',
      { siteCompatMode: 'smart', scanContext }
    )

    expect(scanRoot).toBeNull()
    expect(nodes).toHaveLength(0)
    expect(scanContext.stats.classifiedElements).toBeLessThanOrEqual(1)
  })

  it('collects neutral paragraphs added outside the smart root and includes their adjacent short label', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://ordinary-blocks.example/'),
      configurable: true
    })
    document.body.innerHTML = '<main id="primary"><p>The main guide describes the planting calendar and the equipment used by our volunteers.</p></main>'
    const contentRoot = document.querySelector('#primary')!
    const group = document.createElement('div')
    group.innerHTML = `
      <strong id="late-neutral-title">Watering guidance</strong>
      <div id="late-neutral-body">Record each watering day so the next volunteer can check the soil before adding more water to the garden beds.</div>
      <p id="late-neutral-support">Use a little more water if the soil is dry before the next visit</p>
      <button id="late-neutral-action">Manage account</button>
    `
    document.body.append(group)
    const nodes = collectDynamicTranslationNodes(group, contentRoot, 'smart', {
      siteCompatMode: 'smart',
      scanContext: createScanContext()
    })
    expect(nodes.map(node => node.id)).toEqual(['late-neutral-title', 'late-neutral-body', 'late-neutral-support'])
  })

  it('collects an inserted list introduction from independent reading items', () => {
    Object.defineProperty(window, 'location', { value: new URL('https://unadapted.example/workshop'), configurable: true })
    document.body.innerHTML = '<main id="content-root"><p>The guide explains how volunteers prepare shared equipment and review changes before another team arrives.</p></main>'
    const root = document.querySelector('#content-root')!
    const note = document.createElement('aside')
    note.innerHTML = `<strong>Practical advice</strong><p id="late-list-lead">Consider these approaches</p><ol>
      <li><div>Keep a local copy of the working configuration so every administrator can inspect the settings before the next upgrade.</div></li>
      <li><p>Record changes in a shared log so another volunteer can reproduce the result and explain differences during a later review.</p></li>
    </ol>`
    document.body.append(note)
    const context = createScanContext()
    const nodes = collectDynamicTranslationNodes(note, root, 'smart', { siteCompatMode: 'smart', scanContext: context })
    expect(nodes.map(node => node.id)).toContain('late-list-lead')
    expect(context.budgetUsage.dynamic).toBeGreaterThan(0)
    expect(context.budgetUsage.supplemental).toBe(0)
  })

  it.each([
    ['heading', 'h1'], ['wrapper', 'h1'],
    ['heading', 'span role="heading" aria-level="1"'], ['wrapper', 'span role="heading" aria-level="1"']
  ])('collects a semantic page title outside main for a dynamic %s root (%s)', (kind, headingTag) => {
    Object.defineProperty(window, 'location', { value: new URL('https://unadapted.example/shared-tools'), configurable: true })
    document.title = 'Building shared tools • Workshop notes'
    document.body.innerHTML = '<main><p>The guide explains how volunteers prepare shared equipment and review changes before another team arrives.</p></main>'
    const main = document.querySelector('main')!, wrapper = document.createElement('div')
    wrapper.innerHTML = `<${headingTag} id="late-heading">Building shared <code>tools</code></${headingTag.split(' ')[0]}>`
    document.body.prepend(wrapper)
    const heading = wrapper.firstElementChild!
    const nodes = collectDynamicTranslationNodes(kind === 'heading' ? heading : wrapper, main, 'smart', { siteCompatMode: 'smart', scanContext: createScanContext() })
    expect(nodes).toContain(heading)
    expect(heading.querySelector('code')?.textContent).toBe('tools')
  })

  it.each([
    ['https://another-author.blogspot.com/workshop', 'blogger-followers-widget.html', '#followers-title'],
    ['https://claude.nagdy.me/learn/shared-workspace/', 'claude-course-metadata.html', '#level-line']
  ])('keeps the approved adaptation in dynamic scans on %s', (url, fixture, selector) => {
    Object.defineProperty(window, 'location', { value: new URL(url), configurable: true })
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/' + fixture, 'utf8')
    const node = document.querySelector(selector)!, main = document.querySelector('main')!
    const nodes = collectDynamicTranslationNodes(node, main, 'smart', { siteCompatMode: 'smart', scanContext: createScanContext() })
    expect(nodes.some(target => target === node || target.contains(node))).toBe(false)
  })

  it.each(['title text', 'title replacement', 'head replacement', 'competing heading removal'])('rechecks untranslated headings after %s without rescanning unrelated head content', async change => {
    vi.useFakeTimers()
    class ImmediateIntersectionObserver {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) { this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver) }
      unobserve() {}
      disconnect() {}
      takeRecords() { return [] }
    }
    class CapturingMutationObserver {
      static instances: CapturingMutationObserver[] = []
      readonly targets: Node[] = []
      readonly options: MutationObserverInit[] = []
      disconnect = vi.fn()
      constructor(readonly callback: MutationCallback) { CapturingMutationObserver.instances.push(this) }
      observe(target: Node, options: MutationObserverInit) { this.targets.push(target); this.options.push(options) }
      takeRecords() { return [] }
      notify(records: Partial<MutationRecord>[]) { this.callback(records as MutationRecord[], this as unknown as MutationObserver) }
    }
    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', CapturingMutationObserver)
    const originalHead = document.head
    document.title = 'Loading'
    document.body.innerHTML = `<div><h1 id="late-heading">Building shared <code>tools</code></h1></div>
      ${change === 'competing heading removal' ? '<h1 id="other-heading">Other title</h1>' : ''}
      <main><p>Keep a local copy of the working configuration so every administrator can inspect the settings before the next upgrade.</p></main>`
    vi.mocked(translateText).mockImplementation(async origin => origin.replace(/[A-Za-z]+/g, '正文'))
    const heading = document.querySelector('#late-heading')!
    try {
      autoTranslateEnglishPage('smart')
      await vi.runAllTimersAsync()
      expect(heading.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
      const rootObserver = CapturingMutationObserver.instances.find(observer => observer.targets.includes(document.documentElement))!
      const titleObserver = CapturingMutationObserver.instances.find(observer => observer.targets.includes(document.querySelector('title')!))!
      expect(rootObserver.options[rootObserver.targets.indexOf(document.head)]).toEqual({ childList: true })
      const calls = vi.mocked(translateText).mock.calls.length
      rootObserver.notify([{ type: 'childList', target: document.head, addedNodes: [] as unknown as NodeList }])
      await vi.runAllTimersAsync()
      expect(translateText).toHaveBeenCalledTimes(calls)
      // A matching metadata value that changes again before the scan must not leave cached permission.
      if (change === 'title text') {
        document.title = 'Building shared tools • Workshop notes'
        titleObserver.notify([{ type: 'characterData', target: document.querySelector('title')!.firstChild! }])
        document.title = 'Unrelated page'
        titleObserver.notify([{ type: 'characterData', target: document.querySelector('title')!.firstChild! }])
        await vi.runAllTimersAsync()
        expect(heading.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
      }
      if (change === 'competing heading removal') {
        document.title = 'Building shared tools • Workshop notes'
        titleObserver.notify([{ type: 'characterData', target: document.querySelector('title')!.firstChild! }])
        const other = document.querySelector('#other-heading')!
        other.remove()
        CapturingMutationObserver.instances.find(observer => observer.targets.includes(document.body))!.notify([
          { type: 'childList', target: document.body, addedNodes: [] as unknown as NodeList, removedNodes: [other] as unknown as NodeList }
        ])
      } else if (change === 'title replacement' || change === 'head replacement') {
        const replacement = document.createElement(change === 'head replacement' ? 'head' : 'title')
        if (change === 'head replacement') replacement.innerHTML = '<title>Building shared tools • Workshop notes</title>'
        else replacement.textContent = 'Building shared tools • Workshop notes'
        const old = change === 'head replacement' ? document.head : document.querySelector('title')!
        old.replaceWith(replacement)
        rootObserver.notify([{ type: 'childList', target: change === 'head replacement' ? document.documentElement : document.head, addedNodes: [replacement] as unknown as NodeList }])
        expect(titleObserver.targets).toContain(document.querySelector('title'))
      } else {
        document.title = 'Building shared tools • Workshop notes'
        titleObserver.notify([{ type: 'characterData', target: document.querySelector('title')!.firstChild! }])
      }
      await vi.runAllTimersAsync()
      expect(heading.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).not.toBeNull()
      const completedCalls = vi.mocked(translateText).mock.calls.length
      document.title = 'Another page title'
      titleObserver.notify([{ type: 'characterData', target: document.querySelector('title')!.firstChild! }])
      await vi.runAllTimersAsync()
      expect(translateText).toHaveBeenCalledTimes(completedCalls)
      restoreOriginalContent()
      expect(titleObserver.disconnect).toHaveBeenCalled()
    } finally {
      restoreOriginalContent()
      if (document.head !== originalHead) document.head.replaceWith(originalHead)
      vi.unstubAllGlobals()
      vi.useRealTimers()
    }
  })

  it('keeps dynamic readable paragraphs inside heavy content roots within the dynamic budget', () => {
    const scanContext = createScanContext()
    document.body.innerHTML = `
      <main id="content-root">
        <article id="live-story">
          <div id="dynamic-batch">
            ${Array.from({ length: 120 }, (_, index) => `<span class="badge">Badge ${index}</span>`).join('')}
            <p id="dynamic-readable">This newly inserted live update contains enough context to be translated after the heavy page batches DOM mutations.</p>
          </div>
        </article>
      </main>
    `

    const nodes = collectDynamicTranslationNodes(
      document.querySelector('#dynamic-batch')!,
      document.querySelector('#content-root')!,
      'smart',
      { siteCompatMode: 'smart', scanContext }
    )

    expect(nodes.map(node => node.id)).toContain('dynamic-readable')
    expect(scanContext.stats.classifiedElements).toBeLessThanOrEqual(800)
  })

  it('does not append an outdated bilingual result after the source text changes', async () => {
    let resolveTranslation!: (value: string) => void
    vi.mocked(translateText).mockReturnValue(new Promise(resolve => {
      resolveTranslation = resolve
    }))
    document.body.innerHTML = `
      <article>
        <p id="target"><span id="source">CASE-PENDING-V1: The original paragraph is long enough to be translated before the host updates it.</span></p>
      </article>
    `

    const target = document.querySelector('#target') as HTMLElement
    const translation = handleBilingualTranslation(target, false)
    document.querySelector('#source')!.textContent = 'CASE-PENDING-V2: The host replaced the paragraph while the translation request was still pending.'
    resolveTranslation('CASE-PENDING-V1 的旧译文')
    await translation

    expect(target.textContent).toContain('CASE-PENDING-V2')
    expect(target.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
  })

  it('does not let an older automatic request clear a newer translation attempt on the same host', async () => {
    class ImmediateIntersectionObserver {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      unobserve() {}
      disconnect() {}
      takeRecords() { return [] }
    }
    class CapturingMutationObserver {
      static instances: CapturingMutationObserver[] = []
      readonly observedTargets: Node[] = []
      constructor(readonly callback: MutationCallback) {
        CapturingMutationObserver.instances.push(this)
      }
      observe(target: Node) { this.observedTargets.push(target) }
      disconnect() {}
      takeRecords() { return [] }
    }

    let resolveFirstTranslation!: (value: string) => void
    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', CapturingMutationObserver)
    vi.mocked(translateText).mockImplementation((origin: string) => {
      if (origin.includes('CASE-RACE-V1')) {
        return new Promise(resolve => {
          resolveFirstTranslation = resolve
        })
      }
      return Promise.resolve('CASE-RACE-V2 的新译文')
    })
    document.body.innerHTML = '<main><article><p id="target"><span id="source">CASE-RACE-V1: The first request remains pending while the live host changes.</span></p></article></main>'

    try {
      autoTranslateEnglishPage('full')
      await new Promise(resolve => setTimeout(resolve, 0))
      const target = document.querySelector('#target') as HTMLElement
      const source = document.querySelector('#source')!
      const firstNodeId = target.getAttribute(TRANSLATED_ID_ATTR)
      source.textContent = 'CASE-RACE-V2: The same connected host now contains newer text that needs its own translation.'

      const bodyObserver = CapturingMutationObserver.instances.find(observer => observer.observedTargets.includes(document.body))
      bodyObserver?.callback([{ type: 'characterData', target: source.firstChild! } as unknown as MutationRecord], bodyObserver as unknown as MutationObserver)
      await Promise.resolve()
      await Promise.resolve()

      const secondNodeId = target.getAttribute(TRANSLATED_ID_ATTR)
      expect(secondNodeId).not.toBe(firstNodeId)
      expect(target.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)?.textContent).toContain('CASE-RACE-V2 的新译文')

      resolveFirstTranslation('CASE-RACE-V1 的旧译文')
      await Promise.resolve()
      await Promise.resolve()

      expect(target.getAttribute(TRANSLATED_ID_ATTR)).toBe(secondNodeId)
      expect(target.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)?.textContent).toContain('CASE-RACE-V2 的新译文')
      expect(target.textContent).not.toContain('CASE-RACE-V1 的旧译文')
    } finally {
      restoreOriginalContent()
      vi.unstubAllGlobals()
    }
  })

  it('does not overwrite updated host content with an outdated LLM translation-only result', async () => {
    let resolveTranslation!: (value: string) => void
    mockConfig.service = 'deepseek'
    mockConfig.display = 0
    vi.mocked(translateText).mockReturnValue(new Promise(resolve => {
      resolveTranslation = resolve
    }))
    document.body.innerHTML = '<p id="target">CASE-SINGLE-V1: The original translation-only source is replaced while its request remains pending.</p>'

    const target = document.querySelector('#target') as HTMLElement
    const translation = handleSingleTranslation(target, false)
    target.textContent = 'CASE-SINGLE-V2: The website supplied newer content before the legacy translation-only request completed.'
    resolveTranslation('第一版对应的旧译文')
    await translation

    expect(target.textContent).toContain('CASE-SINGLE-V2')
    expect(target.textContent).not.toContain('第一版对应的旧译文')
  })

  it('ignores legacy HTML cache entries and preserves the original link during LLM translation', async () => {
    mockConfig.service = 'deepseek'
    mockConfig.display = 0
    const cached = vi.spyOn(cache, 'localGet').mockReturnValue('<p id="target"><a href="/old">缓存中的旧译文</a></p>')
    vi.mocked(translateText).mockResolvedValue('当前译文')
    document.body.innerHTML = '<p id="target"><a href="/first">The original linked source is ready for translation.</a></p>'

    try {
      const target = document.querySelector('#target') as HTMLElement
      const link = target.querySelector('a')!
      await handleSingleTranslation(target, false)

      expect(cached).not.toHaveBeenCalled()
      expect(translateText).toHaveBeenCalledTimes(1)
      expect(target.querySelector('a')).toBe(link)
      expect(link.getAttribute('href')).toBe('/first')
      expect(link.textContent).toBe('当前译文')
      restoreOriginalContent()
      expect(target.querySelector('a')).toBe(link)
      expect(link.textContent).toBe('The original linked source is ready for translation.')
    } finally {
      cached.mockRestore()
    }
  })

  it('preserves host updates when automatic bilingual translation is restored', async () => {
    vi.mocked(translateText).mockResolvedValue('第一版译文')
    document.body.innerHTML = `
      <article>
        <p id="target"><span id="source">CASE-RESTORE-V1: The website initially rendered this readable paragraph for translation.</span></p>
      </article>
    `

    const target = document.querySelector('#target') as HTMLElement
    target.setAttribute(TRANSLATED_ATTR, 'true')
    target.setAttribute(TRANSLATED_ID_ATTR, 'fr-node-restore')
    originalContents.set('fr-node-restore', target.innerHTML)
    await handleBilingualTranslation(target, false, { removeExisting: false })

    document.querySelector('#source')!.textContent = 'CASE-RESTORE-V2: The website updated this paragraph after OnlyTranslate appended its translation.'
    restoreOriginalContent()

    expect(target.textContent).toContain('CASE-RESTORE-V2')
    expect(target.textContent).not.toContain('CASE-RESTORE-V1')
    expect(target.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
  })

  it('does not restore an LLM translation-only snapshot over newer host content', async () => {
    class ImmediateIntersectionObserver {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      unobserve() {}
      disconnect() {}
      takeRecords() { return [] }
    }
    class NoopMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() { return [] }
    }

    mockConfig.service = 'deepseek'
    mockConfig.display = 0
    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', NoopMutationObserver)
    vi.mocked(translateText).mockResolvedValue('只译写入的仅译文结果')
    document.body.innerHTML = '<main><article><p id="target">CASE-SINGLE-RESTORE-V1: The website rendered this paragraph before translation.</p></article></main>'

    try {
      autoTranslateEnglishPage('full')
      await new Promise(resolve => setTimeout(resolve, 0))
      const target = document.querySelector('#target') as HTMLElement
      expect(target.textContent).toContain('只译写入的仅译文结果')

      target.innerHTML = '<strong>CASE-SINGLE-RESTORE-V2: The website replaced the translated host with current content.</strong>'
      restoreOriginalContent()

      expect(target.textContent).toContain('CASE-SINGLE-RESTORE-V2')
      expect(target.textContent).not.toContain('CASE-SINGLE-RESTORE-V1')
    } finally {
      restoreOriginalContent()
      vi.unstubAllGlobals()
    }
  })

  it('retranslates a translated host when its original text changes', async () => {
    vi.useFakeTimers()
    class ImmediateIntersectionObserver {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      unobserve() {}
      disconnect() {}
      takeRecords() { return [] }
    }
    class CapturingMutationObserver {
      static instances: CapturingMutationObserver[] = []
      readonly observedTargets: Node[] = []
      constructor(readonly callback: MutationCallback) {
        CapturingMutationObserver.instances.push(this)
      }
      observe(target: Node) { this.observedTargets.push(target) }
      disconnect() {}
      takeRecords() { return [] }
    }

    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', CapturingMutationObserver)
    vi.mocked(translateText).mockImplementation((origin: string) => Promise.resolve(
      origin.includes('CASE-AFTER-V2') ? '第二版译文' : '第一版译文'
    ))
    document.body.innerHTML = `
      <main><article><p id="target"><span id="source">CASE-AFTER-V1: This original paragraph is translated before the live website updates it.</span></p></article></main>
    `

    try {
      autoTranslateEnglishPage('full')
      await vi.runAllTimersAsync()
      const target = document.querySelector('#target') as HTMLElement
      expect(target.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)?.textContent).toContain('第一版译文')

      const bodyObserver = CapturingMutationObserver.instances.find(observer => observer.observedTargets.includes(document.body))
      const loadingNode = document.createElement('span')
      loadingNode.className = 'only-translate-loading'
      const callsBeforeStatusRemoval = vi.mocked(translateText).mock.calls.length
      bodyObserver?.callback([{
        type: 'childList',
        target,
        addedNodes: [],
        removedNodes: [loadingNode],
      } as unknown as MutationRecord], bodyObserver as unknown as MutationObserver)
      await vi.runAllTimersAsync()
      expect(vi.mocked(translateText)).toHaveBeenCalledTimes(callsBeforeStatusRemoval)

      const source = document.querySelector('#source')!
      source.textContent = 'CASE-AFTER-V2: The live website changed the original paragraph after translation completed.'
      bodyObserver?.callback([{ type: 'characterData', target: source.firstChild! } as unknown as MutationRecord], bodyObserver as unknown as MutationObserver)
      await vi.runAllTimersAsync()

      expect(vi.mocked(translateText).mock.calls.some(([origin]) => origin.includes('CASE-AFTER-V2'))).toBe(true)
      expect(target.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)?.textContent).toContain('第二版译文')
    } finally {
      restoreOriginalContent()
      vi.unstubAllGlobals()
      vi.useRealTimers()
    }
  })

  it('restarts active translation after SPA main and body replacements', async () => {
    vi.useFakeTimers()
    class ImmediateIntersectionObserver {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      unobserve() {}
      disconnect() {}
      takeRecords() { return [] }
    }
    class CapturingMutationObserver {
      static instances: CapturingMutationObserver[] = []
      readonly observedTargets: Node[] = []
      constructor(readonly callback: MutationCallback) {
        CapturingMutationObserver.instances.push(this)
      }
      observe(target: Node) { this.observedTargets.push(target) }
      disconnect() {}
      takeRecords() { return [] }
    }

    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', CapturingMutationObserver)
    vi.mocked(translateText).mockImplementation((origin: string) => Promise.resolve(`译文：${origin}`))
    document.body.innerHTML = `
      <main id="content-root"><article><p>CASE-SPA-V1: The first route contains a readable article before client-side navigation.</p></article></main>
    `

    try {
      autoTranslateEnglishPage('smart')
      await vi.runAllTimersAsync()

      const replacementMain = document.createElement('main')
      replacementMain.id = 'content-root'
      replacementMain.innerHTML = '<article><p>CASE-SPA-MAIN-V2: The second route replaced the main reading region without reloading the document.</p></article>'
      document.querySelector('#content-root')!.replaceWith(replacementMain)
      const bodyObserver = CapturingMutationObserver.instances.find(observer => observer.observedTargets.includes(document.body))
      bodyObserver?.callback([{ type: 'childList', target: document.body, addedNodes: [replacementMain] } as unknown as MutationRecord], bodyObserver as unknown as MutationObserver)
      await vi.runAllTimersAsync()

      expect(vi.mocked(translateText).mock.calls.some(([origin]) => origin.includes('CASE-SPA-MAIN-V2'))).toBe(true)

      const replacementBody = document.createElement('body')
      replacementBody.innerHTML = '<main><article><p>CASE-SPA-BODY-V3: The third route replaced the complete body while preserving the document.</p></article></main>'
      document.documentElement.replaceChild(replacementBody, document.body)
      const rootObserver = CapturingMutationObserver.instances
        .filter(observer => observer.observedTargets.includes(document.documentElement))
        .slice(-1)[0]
      rootObserver?.callback([{ type: 'childList', target: document.documentElement, addedNodes: [replacementBody] } as unknown as MutationRecord], rootObserver as unknown as MutationObserver)
      await vi.runAllTimersAsync()

      expect(vi.mocked(translateText).mock.calls.some(([origin]) => origin.includes('CASE-SPA-BODY-V3'))).toBe(true)
    } finally {
      restoreOriginalContent()
      vi.unstubAllGlobals()
      vi.useRealTimers()
    }
  })

  it('keeps the translation lifecycle alive across an empty SPA route', async () => {
    vi.useFakeTimers()
    class ImmediateIntersectionObserver {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      unobserve() {}
      disconnect() {}
      takeRecords() { return [] }
    }
    class CapturingMutationObserver {
      static instances: CapturingMutationObserver[] = []
      readonly observedTargets: Node[] = []
      constructor(readonly callback: MutationCallback) {
        CapturingMutationObserver.instances.push(this)
      }
      observe(target: Node) { this.observedTargets.push(target) }
      disconnect() {}
      takeRecords() { return [] }
    }

    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', CapturingMutationObserver)
    vi.mocked(translateText).mockImplementation((origin: string) => Promise.resolve(`译文：${origin}`))
    document.body.innerHTML = '<main id="content-root"><article><p>CASE-EMPTY-SPA-V1: The first route starts with a readable English article.</p></article></main>'

    try {
      autoTranslateEnglishPage('smart')
      await vi.runAllTimersAsync()

      const emptyMain = document.createElement('main')
      emptyMain.id = 'content-root'
      window.history.pushState({}, '', '/empty-spa-route')
      document.querySelector('#content-root')!.replaceWith(emptyMain)
      const firstBodyObserver = CapturingMutationObserver.instances.find(observer => observer.observedTargets.includes(document.body))
      firstBodyObserver?.callback([{ type: 'childList', target: document.body, addedNodes: [emptyMain] } as unknown as MutationRecord], firstBodyObserver as unknown as MutationObserver)
      await vi.runAllTimersAsync()

      const currentBodyObserver = CapturingMutationObserver.instances
        .filter(observer => observer.observedTargets.includes(document.body))
        .slice(-1)[0]
      expect(currentBodyObserver).toBeDefined()
      expect(currentBodyObserver).not.toBe(firstBodyObserver)

      const lateArticle = document.createElement('article')
      lateArticle.innerHTML = '<p>CASE-EMPTY-SPA-V2: English article content arrived after an intermediate route initially rendered no translation targets.</p>'
      emptyMain.appendChild(lateArticle)
      currentBodyObserver?.callback([{ type: 'childList', target: emptyMain, addedNodes: [lateArticle] } as unknown as MutationRecord], currentBodyObserver as unknown as MutationObserver)
      await vi.runAllTimersAsync()

      expect(vi.mocked(translateText).mock.calls.some(([origin]) => origin.includes('CASE-EMPTY-SPA-V2'))).toBe(true)
      expect(lateArticle.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).not.toBeNull()
    } finally {
      restoreOriginalContent()
      vi.unstubAllGlobals()
      vi.useRealTimers()
    }
  })

  it('collects nested open-shadow reading targets without admitting time or page noise', () => {
    // Minimal open-root structure and text captured from the 2026-09-07 RSVP and Lit real-page audits.
    document.body.innerHTML = '<rsvp-connected-guest-client id="client"></rsvp-connected-guest-client><litdev-cookie-banner id="cookie"></litdev-cookie-banner>'
    const clientRoot = document.querySelector('#client')!.attachShadow({ mode: 'open' })
    clientRoot.innerHTML = '<main id="main"><rsvp-site-hero id="hero"></rsvp-site-hero><rsvp-site-agenda id="agenda"></rsvp-site-agenda></main>'
    const heroRoot = clientRoot.querySelector('#hero')!.attachShadow({ mode: 'open' })
    heroRoot.innerHTML = '<h1 id="event-title">DevFest in Silicon Valley 2025</h1><p>Get ready for a full day of innovation!</p>'
    const agendaHost = clientRoot.querySelector('#agenda')!
    const agendaRoot = agendaHost.attachShadow({ mode: 'open' })
    agendaRoot.innerHTML = `
      <h2 id="agenda-title">Agenda</h2>
      <p>Please note seating is available on a first-come, first-served basis, regardless of session reservation status.</p>
      <rsvp-site-session-item id="session"></rsvp-site-session-item>
    `
    const sessionRoot = agendaRoot.querySelector('#session')!.attachShadow({ mode: 'open' })
    sessionRoot.innerHTML = `
      <span id="session-title" class="session__title">Registration &amp; Networking</span>
      <span id="session-time" class="session__time">08:00 - 09:00</span>
      <p id="session-copy">Light breakfast will be served.</p>
    `
    const cookieRoot = document.querySelector('#cookie')!.attachShadow({ mode: 'open' })
    cookieRoot.innerHTML = '<h2>Cookies consent notice</h2><p id="cookie-copy">We use cookies to improve your experience.</p>'

    const result = resolveAutoTranslateTarget('smart')

    expect(result.nodes).toContain(heroRoot.querySelector('#event-title'))
    expect(result.nodes).toContain(agendaRoot.querySelector('#agenda-title'))
    expect(result.nodes).toContain(sessionRoot.querySelector('#session-title'))
    expect(result.nodes).toContain(sessionRoot.querySelector('#session-copy'))
    expect(result.nodes).not.toContain(sessionRoot.querySelector('#session-time'))
    expect(result.nodes).not.toContain(cookieRoot.querySelector('#cookie-copy'))
  })

  it('supports cancelling asynchronous open-shadow target discovery', async () => {
    const controller = new AbortController()
    controller.abort()

    await expect(resolveAutoTranslationTargetAsync('smart', { signal: controller.signal }))
      .rejects.toMatchObject({ name: 'AbortError' })
  })

  it('does not start translations after a pending target collection is restored', async () => {
    vi.useFakeTimers()
    document.body.innerHTML = `<article><p id="source">The article remains unchanged when collection is cancelled.</p>${
      Array.from({ length: 450 }, (_, index) => `<div data-index="${index}"></div>`).join('')
    }</article>`

    try {
      autoTranslateEnglishPage('smart')
      restoreOriginalContent()
      await vi.runAllTimersAsync()

      expect(translateText).not.toHaveBeenCalled()
      expect(document.querySelector('#source')?.hasAttribute(TRANSLATED_ATTR)).toBe(false)
    } finally {
      restoreOriginalContent()
      vi.useRealTimers()
    }
  })

  it('collects and translates all six navigation labels including native slot fallback text without leaking framework comments', async () => {
    class ImmediateIntersectionObserver {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) { this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver) }
      unobserve() {}
      disconnect() {}
      takeRecords() { return [] }
    }
    class NoopMutationObserver {
      observe() {}
      disconnect() {}
      takeRecords() { return [] }
    }
    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', NoopMutationObserver)
    mockConfig.translationScope = 'full'
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/slot-fallback-menu.html', 'utf8')
    const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('a'))
    const roots: ShadowRoot[] = []
    for (const link of links.filter(node => node.querySelector('slot'))) {
      const host = document.createElement('navigation-item')
      link.replaceWith(host)
      const root = host.attachShadow({ mode: 'open' })
      root.appendChild(link)
      roots.push(root)
      const slot = link.querySelector('slot')!
      // Chromium 的 flatten:true 在未分配内容时返回备用节点；补齐测试 DOM 的这项原生语义。
      vi.spyOn(slot, 'assignedNodes').mockImplementation(options => options?.flatten ? Array.from(slot.childNodes) : [])
    }
    const originals = links.map(link => ({ html: link.outerHTML, source: link.querySelector('slot')?.lastChild ?? link.firstChild }))
    const listener = vi.fn((event: Event) => event.preventDefault())
    links.forEach(link => link.addEventListener('click', listener))
    vi.mocked(translateText).mockImplementation(async text => `译：${text.trim()}`)
    try {
      const targets = resolveAutoTranslateTarget('full').nodes as HTMLElement[]
      const sources = targets.map(node => getTranslatableText(node).trim())
      expect(sources.sort()).toEqual(['Software', 'Infrastructure', 'Consulting', 'Support', 'Think', 'Developer Tools'].sort())
      autoTranslateEnglishPage('full')
      await vi.waitFor(() => {
        expect(translateText).toHaveBeenCalledTimes(6)
        expect(links.every(link => link.querySelector(`.${BILINGUAL_TEXT_CLASS}`))).toBe(true)
      })
      expect(vi.mocked(translateText).mock.calls.every(call => !call[0].includes('lit$'))).toBe(true)
      for (const link of links) {
        const translation = link.querySelector<HTMLElement>(`.${BILINGUAL_TEXT_CLASS}`)!
        expect(translation).not.toBeNull()
        translation.click()
      }
      expect(listener).toHaveBeenCalledTimes(6)
      restoreOriginalContent()
      links.forEach((link, index) => {
        expect(link.outerHTML).toBe(originals[index].html)
        expect(link.contains(originals[index].source)).toBe(true)
      })
      expect(roots.every(root => !root.querySelector(`.${BILINGUAL_CONTENT_CLASS}`))).toBe(true)
    } finally { restoreOriginalContent(); vi.unstubAllGlobals() }
  })

  it('uses assigned slot content once and falls back when the assignment changes', () => {
    document.body.innerHTML = `
      <article>
        <p>The article context keeps the projected component inside smart reading scope.</p>
        <projected-copy id="host"><p id="assigned" slot="copy">Assigned article copy should be translated exactly once.</p></projected-copy>
      </article>
    `
    const root = document.querySelector('#host')!.attachShadow({ mode: 'open' })
    root.innerHTML = '<slot name="copy"><p id="fallback">Fallback article copy becomes visible without an assignment.</p></slot>'
    const slot = root.querySelector('slot')!
    const assignedNodes = slot.assignedNodes.bind(slot)
    vi.spyOn(slot, 'assignedNodes').mockImplementation(options => {
      const assigned = assignedNodes()
      return options?.flatten && assigned.length === 0 ? Array.from(slot.childNodes) : assignedNodes(options)
    })
    const assigned = document.querySelector('#assigned')!
    const fallback = root.querySelector('#fallback')!

    const assignedResult = resolveAutoTranslateTarget('smart')
    expect(assignedResult.nodes.filter(node => node === assigned)).toHaveLength(1)
    expect(assignedResult.nodes).not.toContain(fallback)
    expect(resolveAutoTranslateTarget('full').nodes).not.toContain(fallback)

    assigned.setAttribute('slot', 'unused')
    const fallbackResult = resolveAutoTranslateTarget('smart')
    expect(fallbackResult.nodes).not.toContain(assigned)
    expect(fallbackResult.nodes).toContain(fallback)
    const fullFallback = resolveAutoTranslateTarget('full').nodes
    expect(fullFallback).not.toContain(assigned)
    expect(fullFallback.filter(node => node === fallback)).toHaveLength(1)
  })

  it.each([1, 0])('applies and restores display mode %s inside an open shadow root', async display => {
    class ImmediateIntersectionObserver {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      unobserve() {}
      disconnect() {}
      takeRecords() { return [] }
    }
    class NoopMutationObserver {
      constructor(_callback: MutationCallback) {}
      observe(_target: Node) {}
      disconnect() {}
      takeRecords() { return [] }
    }

    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver)
    vi.stubGlobal('MutationObserver', NoopMutationObserver)
    vi.mocked(translateText).mockImplementation((origin: string) => Promise.resolve(`译文：${origin}`))
    mockConfig.display = display
    document.body.innerHTML = `
      <article><p>The outer paragraph establishes the primary reading scope for this test.</p><event-copy id="host"></event-copy></article>
    `
    const root = document.querySelector('#host')!.attachShadow({ mode: 'open' })
    root.innerHTML = '<p id="shadow-copy">The session description is rendered inside an open shadow root.</p>'
    const original = root.querySelector('#shadow-copy')!.innerHTML

    try {
      autoTranslateEnglishPage('smart')
      await new Promise(resolve => setTimeout(resolve, 0))
      await new Promise(resolve => setTimeout(resolve, 0))

      const translated = root.querySelector<HTMLElement>('#shadow-copy')!
      expect(translated.getAttribute(TRANSLATED_ATTR)).toBe('true')
      expect(translated.textContent).toContain('译文：')

      restoreOriginalContent()
      expect(root.querySelector('#shadow-copy')?.innerHTML).toBe(original)
      expect(root.querySelector(`[${TRANSLATED_ATTR}], .${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
      expect(root.querySelector('style[data-only-translate-shadow-style="true"]')).toBeNull()
    } finally {
      restoreOriginalContent()
      vi.unstubAllGlobals()
    }
  })

  it('continues dynamic shadow-root work beyond the per-flush batch limit', async () => {
    vi.useFakeTimers()
    class PassiveIntersectionObserver {
      observe(_target: Element) {}
      unobserve() {}
      disconnect() {}
      takeRecords() { return [] }
    }
    class CapturingMutationObserver {
      static instances: CapturingMutationObserver[] = []
      observedTargets: Node[] = []
      constructor(readonly callback: MutationCallback) {
        CapturingMutationObserver.instances.push(this)
      }
      observe(target: Node) { this.observedTargets.push(target) }
      disconnect() { this.observedTargets = [] }
      takeRecords() { return [] }
    }

    vi.stubGlobal('IntersectionObserver', PassiveIntersectionObserver)
    vi.stubGlobal('MutationObserver', CapturingMutationObserver)
    vi.mocked(translateText).mockImplementation((origin: string) => Promise.resolve(`译文：${origin}`))
    document.body.innerHTML = `
      <article><p>The primary article introduces a long sequence of live agenda updates.</p><live-agenda id="host"></live-agenda></article>
    `
    const root = document.querySelector('#host')!.attachShadow({ mode: 'open' })
    root.innerHTML = '<section id="updates"><p>An initial agenda entry is already visible.</p></section>'

    try {
      autoTranslateEnglishPage('smart')
      await vi.runAllTimersAsync()
      const contentObserver = CapturingMutationObserver.instances.find(observer => observer.observedTargets.includes(root))
      expect(contentObserver).toBeDefined()

      const updates = root.querySelector('#updates')!
      const records: MutationRecord[] = []
      for (let index = 0; index < 40; index++) {
        const paragraph = document.createElement('p')
        paragraph.textContent = `Dynamic agenda item ${index}: this description contains enough readable English text for translation.`
        updates.appendChild(paragraph)
        records.push({
          type: 'childList',
          target: updates,
          addedNodes: [paragraph],
          removedNodes: []
        } as unknown as MutationRecord)
      }
      contentObserver!.callback(records, contentObserver as unknown as MutationObserver)
      await vi.runAllTimersAsync()

      expect(vi.mocked(translateText).mock.calls.some(([origin]) => origin.includes('Dynamic agenda item 39'))).toBe(true)
    } finally {
      restoreOriginalContent()
      vi.unstubAllGlobals()
      vi.useRealTimers()
    }
  })
  it('translates full-page controls without exposing input text or replacing original controls', async () => {
    mockConfig.translationScope = 'full'
    mockConfig.display = 0
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/full-page-interface.html', 'utf8')
    const button = document.querySelector<HTMLButtonElement>('#full-save')!
    const link = document.querySelector<HTMLAnchorElement>('#full-home')!
    const input = document.querySelector<HTMLInputElement>('input')!
    input.value = 'new user input'
    const onClick = vi.fn((event: Event) => event.preventDefault())
    button.addEventListener('click', onClick)
    const originalMain = document.querySelector('main')!.innerHTML
    vi.mocked(translateText).mockImplementation(async origin => origin.split(/(__ONLY_TRANSLATE_(?:SLOT_\d+|INLINE_\d+_[a-z0-9]+)__)/g)
      .map(part => part.startsWith('__ONLY_TRANSLATE_') ? part : part.replace(/[A-Za-z]+/g, '译')).join(''))
    try {
      const targets = resolveAutoTranslateTarget('full').nodes
      await Promise.all(targets.map(node => handleSingleTranslation(node as HTMLElement, false)))
      expect(button.textContent).toContain('译')
      expect(link.textContent).toContain('译')
      expect(document.querySelector('#full-save')).toBe(button)
      expect(link.getAttribute('href')).toBe('/')
      button.click()
      expect(onClick).toHaveBeenCalledTimes(1)
      expect(input.value).toBe('new user input')
      expect(vi.mocked(translateText).mock.calls.map(call => call[0]).join(' ')).not.toMatch(/private draft|Private editable|Private selection|Private message/)
      restoreOriginalContent()
      expect(button.textContent).toBe('Save changes')
      expect(document.querySelector('main')!.innerHTML).toBe(originalMain)
      expect(input.value).toBe('new user input')
    } finally { restoreOriginalContent() }
  })

  it('keeps full-page bilingual button labels inline and preserves focus and native click events', async () => {
    mockConfig.translationScope = 'full'
    document.body.innerHTML = '<button id="compact" style="display: inline-flex"><span>Save changes</span></button>'
    const button = document.querySelector<HTMLButtonElement>('#compact')!
    const label = button.firstChild
    const listener = vi.fn()
    button.addEventListener('click', listener)
    button.focus()
    vi.mocked(translateText).mockResolvedValue('保存更改')
    try {
      await handleBilingualTranslation(button, false)
      expect(button.querySelector('br')).toBeNull()
      expect(button.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)?.classList.contains('only-translate-bilingual-content--inline')).toBe(true)
      expect(button.firstElementChild?.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).not.toBeNull()
      expect(button.style.display).toBe('inline-flex')
      expect(document.activeElement).toBe(button)
      button.click()
      expect(listener).toHaveBeenCalledTimes(1)
      restoreOriginalContent()
      expect(button.firstChild).toBe(label)
      expect(button.textContent).toBe('Save changes')
    } finally { restoreOriginalContent() }
  })

  it('renders ordinary fixed-height card titles and captions inline and restores the original structure', async () => {
    mockConfig.translationScope = 'full'
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/short-copy-fixed-height.html', 'utf8')
    const original = document.body.innerHTML
    const link = document.querySelector<HTMLAnchorElement>('a.card')!
    const listener = vi.fn((event: Event) => event.preventDefault())
    link.addEventListener('click', listener)
    const title = document.querySelector<HTMLElement>('#card-title')!
    const text = title.querySelector('span')!.firstChild
    vi.mocked(translateText).mockResolvedValue('一段需要在窄容器中换行的很长的中文译文')
    try {
      for (const id of ['section-title', 'card-title', 'card-description', 'other-title', 'other-description']) {
        const host = document.getElementById(id)!
        await handleBilingualTranslation(host, false)
        expect(host.querySelector('br')).toBeNull()
        expect(host.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)?.classList.contains('only-translate-bilingual-content--inline')).toBe(true)
      }
      expect(title.style.height).toBe('auto')
      expect(title.style.minHeight).toBe('24px')
      expect(title.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)?.parentElement?.tagName).toBe('SPAN')
      expect(link.style.height).toBe('')
      title.querySelector<HTMLElement>(`.${BILINGUAL_TEXT_CLASS}`)!.click()
      expect(listener).toHaveBeenCalledTimes(1)
      restoreOriginalContent()
      expect(document.body.innerHTML).toBe(original)
      expect(document.querySelector('a.card')).toBe(link)
      expect(title.querySelector('span')!.firstChild).toBe(text)
    } finally { restoreOriginalContent() }
  })

  it.each([
    ['notification', 'notification-action'],
    ['generic-notification', 'generic-action'],
  ])('mounts a long notification inside its original action and removes it with that action: %s', async (hostId, actionId) => {
    mockConfig.translationScope = 'full'
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/single-control-notification.html', 'utf8')
    const host = document.getElementById(hostId)!
    const action = document.getElementById(actionId)!
    const original = host.innerHTML
    const source = action.querySelector('span')!.firstChild
    const listener = vi.fn((event: Event) => event.preventDefault())
    action.addEventListener('click', listener)
    vi.mocked(translateText).mockResolvedValue('查看新消息或更新的主题')
    try {
      await handleBilingualTranslation(host, false)
      const translation = host.querySelector<HTMLElement>(`.${BILINGUAL_TEXT_CLASS}`)!
      expect(action.contains(translation)).toBe(true)
      expect(translation.closest(`.${BILINGUAL_CONTENT_CLASS}`)?.classList.contains('only-translate-bilingual-content--inline')).toBe(true)
      expect(host.style.position).toBe('')
      translation.click()
      expect(listener).toHaveBeenCalledTimes(1)
      restoreOriginalContent()
      expect(host.innerHTML).toBe(original)
      expect(document.getElementById(actionId)).toBe(action)
      expect(action.querySelector('span')!.firstChild).toBe(source)
      await handleBilingualTranslation(host, false)
      action.remove()
      expect(host.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
      restoreOriginalContent()
      expect(document.getElementById(actionId)).toBeNull()
    } finally { restoreOriginalContent() }
  })

  it('does not append a late notification translation after the website removes its action', async () => {
    mockConfig.translationScope = 'full'
    document.body.innerHTML = fs.readFileSync('tests/fixtures/translation-target/single-control-notification.html', 'utf8')
    const host = document.getElementById('notification')!
    let finish!: (text: string) => void
    vi.mocked(translateText).mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    try {
      const pending = handleBilingualTranslation(host, false)
      document.getElementById('notification-action')!.remove()
      finish('查看新消息或更新的主题')
      await pending
      expect(host.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBeNull()
      expect(host.textContent?.trim()).toBe('')
    } finally { restoreOriginalContent() }
  })

  it('keeps a real sidebar label translation inside the original link and restores its exact child structure', async () => {
    mockConfig.translationScope = 'full'
    document.body.innerHTML = '<nav><li id="row" style="display:flex"><a href="/latest" style="display:flex"><span class="icon"><svg></svg></span><span id="label">Topics</span></a></li></nav>'
    const host = document.querySelector<HTMLElement>('#row')!
    const link = host.querySelector('a')!
    const text = document.querySelector('#label')!.firstChild
    const original = host.innerHTML
    const onClick = vi.fn((event: Event) => event.preventDefault())
    link.addEventListener('click', onClick)
    vi.mocked(translateText).mockResolvedValueOnce('主题')
    try {
      await handleBilingualTranslation(host, false)
      const translation = host.querySelector<HTMLElement>(`.${BILINGUAL_TEXT_CLASS}`)!
      expect(translation.closest('a')).toBe(link)
      expect(translation.parentElement?.parentElement?.id).toBe('label')
      expect(host.children.length).toBe(1)
      translation.click()
      expect(onClick).toHaveBeenCalledTimes(1)
      restoreOriginalContent()
      expect(host.innerHTML).toBe(original)
      expect(host.querySelector('a')).toBe(link)
      expect(document.querySelector('#label')!.firstChild).toBe(text)
    } finally { restoreOriginalContent() }
  })

  it('collects newly revealed menu and details text in full mode using the initial scope rules', () => {
    document.body.innerHTML = '<nav id="menu" hidden><button id="menu-action">Open settings</button><a id="menu-go" href="/go">Go</a></nav><details id="details"><summary id="summary">More information</summary><p id="details-copy">Expanded content should be translated in the same scope.</p></details>'
    const menu = document.querySelector<HTMLElement>('#menu')!
    const details = document.querySelector<HTMLDetailsElement>('#details')!
    expect(resolveAutoTranslateTarget('full').nodes).not.toContain(document.querySelector('#menu-action'))
    expect(resolveAutoTranslateTarget('full').nodes).not.toContain(document.querySelector('#details-copy'))
    menu.hidden = false
    details.open = true
    const menuTargets = collectDynamicTranslationNodes(menu, document.body, 'full', { siteCompatMode: 'full', scanContext: createScanContext() })
    const detailsTargets = collectDynamicTranslationNodes(details, document.body, 'full', { siteCompatMode: 'full', scanContext: createScanContext() })
    expect(menuTargets).toEqual(expect.arrayContaining([document.querySelector('#menu-action'), document.querySelector('#menu-go')]))
    expect(menuTargets).not.toContain(menu)
    expect(detailsTargets).toContain(document.querySelector('#details-copy'))
    expect(collectDynamicTranslationNodes(menu, document.body, 'smart', { siteCompatMode: 'smart' })).toEqual([])
  })

  it('does not send separate toolbar controls as one paragraph', () => {
    document.body.innerHTML = '<ul><li id="actions"><a id="edit" href="/edit">Edit</a> <button id="save">Save</button> <button id="close">Close</button></li></ul>'
    const targets = resolveAutoTranslateTarget('full').nodes
    expect(targets).not.toContain(document.querySelector('#actions'))
    for (const id of ['edit', 'save', 'close']) expect(targets.some(target => target === document.getElementById(id) || target.contains(document.getElementById(id)))).toBe(true)
    expect(targets.every(target => target.querySelectorAll('a, button').length <= 1)).toBe(true)
  })

  it('discards a pending result after host attributes change without adding a misleading formatting retry', async () => {
    document.body.innerHTML = '<p id="target">Read <a href="/docs">the docs</a>.</p>'
    const target = document.querySelector<HTMLElement>('#target')!
    let finish!: (text: string) => void
    vi.mocked(translateText).mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    const pending = handleSingleTranslation(target, false)
    target.className = 'new-render-state'
    finish('阅读 __ONLY_TRANSLATE_SLOT_0__ 文档 __ONLY_TRANSLATE_SLOT_1__ 。')
    await pending
    expect(target.textContent).toBe('Read the docs.')
    expect(translateText).toHaveBeenCalledTimes(1)
    expect(mockInsertFailedTip).not.toHaveBeenCalled()
  })

  it('shows failure when the formatting retry only echoes the original protocol text', async () => {
    document.body.innerHTML = '<p id="target">Read <a href="/docs">the docs</a>.</p>'
    const target = document.querySelector<HTMLElement>('#target')!
    vi.mocked(translateText).mockResolvedValueOnce('Invalid response').mockImplementationOnce(async origin => origin)
    await handleSingleTranslation(target, false)
    expect(target.textContent).toBe('Read the docs.')
    expect(mockInsertFailedTip).toHaveBeenCalledTimes(1)
  })

  it('lets the service detect short full-page labels instead of trusting a same-language false positive', async () => {
    mockConfig.translationScope = 'full'
    mockConfig.to = 'en'
    document.body.innerHTML = '<button id="target">Go</button>'
    vi.mocked(resolveTranslationDirection).mockReturnValueOnce({ sourceLang: 'en', targetLang: 'en', shouldTranslate: false })
    vi.mocked(translateText).mockResolvedValueOnce('Go')
    await handleSingleTranslation(document.querySelector<HTMLElement>('#target')!, false)
    expect(translateText).toHaveBeenCalledWith('Go', expect.anything(), expect.objectContaining({ sourceLangHint: 'auto', targetLangHint: 'en' }))
  })

  it('excludes protected nested text from full-page bilingual requests', async () => {
    mockConfig.translationScope = 'full'
    document.body.innerHTML = '<p id="target">Read the guide.<span translate="no">Private unchanged content</span><span hidden>Private hidden content</span><span contenteditable="true">Private editable content</span></p>'
    vi.mocked(translateText).mockResolvedValueOnce('阅读指南。')
    try {
      await handleBilingualTranslation(document.querySelector<HTMLElement>('#target')!, false)
      expect(vi.mocked(translateText).mock.calls[0]![0]).toBe('Read the guide.')
      expect(document.querySelector('[contenteditable]')?.textContent).toBe('Private editable content')
    } finally { restoreOriginalContent() }
  })

  it.each(['text', 'replacement'])('refreshes translation-only hosts after website %s updates and ignores its own text writes', async change => {
    class ImmediateObserver {
      constructor(readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) { this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver) }
      unobserve() {}
      disconnect() {}
    }
    class CapturingObserver {
      static instances: CapturingObserver[] = []
      readonly roots: Node[] = []
      constructor(readonly callback: MutationCallback) { CapturingObserver.instances.push(this) }
      observe(root: Node) { this.roots.push(root) }
      disconnect() {}
    }
    mockConfig.translationScope = 'full'
    mockConfig.display = 0
    vi.stubGlobal('IntersectionObserver', ImmediateObserver)
    vi.stubGlobal('MutationObserver', CapturingObserver)
    document.body.innerHTML = '<p id="target">Read <a href="/docs">the docs</a>.</p>'
    vi.mocked(translateText).mockImplementation(async origin => origin.replace('Read ', '阅读 ').replace('Updated ', '更新 ').replace('the docs', '文档'))
    try {
      autoTranslateEnglishPage('full')
      await new Promise(resolve => setTimeout(resolve, 0))
      const target = document.querySelector<HTMLElement>('#target')!
      const observer = CapturingObserver.instances.find(item => item.roots.includes(document.body))!
      observer.callback([{ type: 'characterData', target: target.firstChild! } as unknown as MutationRecord], observer as unknown as MutationObserver)
      expect(translateText).toHaveBeenCalledTimes(1)
      let mutation: MutationRecord
      if (change === 'text') {
        target.firstChild!.textContent = 'Updated '
        mutation = { type: 'characterData', target: target.firstChild! } as unknown as MutationRecord
      } else {
        target.innerHTML = 'Updated <a href="/new">the docs</a>.'
        mutation = { type: 'childList', target, addedNodes: Array.from(target.childNodes), removedNodes: [] } as unknown as MutationRecord
      }
      const currentLink = target.querySelector('a')
      observer.callback([mutation], observer as unknown as MutationObserver)
      await new Promise(resolve => setTimeout(resolve, 0))
      expect(translateText).toHaveBeenCalledTimes(2)
      expect(target.textContent).toContain('更新')
      expect(target.querySelector('a')).toBe(currentLink)
      restoreOriginalContent()
      expect(target.textContent).toBe('Updated the docs.')
    } finally { restoreOriginalContent(); vi.unstubAllGlobals() }
  })

  it.each(['restore', 'source-update'])('ignores a late bilingual error after %s', async change => {
    document.body.innerHTML = '<p id="target">This original paragraph is waiting for its translation.</p>'
    const target = document.querySelector<HTMLElement>('#target')!
    let reject!: (error: Error) => void
    vi.mocked(translateText).mockReturnValueOnce(new Promise((_resolve, fail) => { reject = fail }))
    const pending = handleBilingualTranslation(target, false)
    if (change === 'restore') restoreOriginalContent()
    else target.textContent = 'New content supplied by the website.'
    const current = target.innerHTML
    reject(new Error('Late upstream failure'))
    await pending
    expect(target.innerHTML).toBe(current)
    expect(mockInsertFailedTip).not.toHaveBeenCalled()
  })

  it.each([[0, 'separate'], [0, 'same-batch'], [1, 'separate'], [1, 'same-batch']] as const)('translates reused nodes after removal with display %s and %s mutations', async (display, timing) => {
    class ImmediateObserver {
      constructor(readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) { this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver) }
      unobserve() {}
      disconnect() {}
    }
    class CapturingObserver {
      static instances: CapturingObserver[] = []
      readonly roots: Node[] = []
      constructor(readonly callback: MutationCallback) { CapturingObserver.instances.push(this) }
      observe(root: Node) { this.roots.push(root) }
      disconnect() {}
    }
    mockConfig.translationScope = 'full'
    mockConfig.display = display
    vi.stubGlobal('IntersectionObserver', ImmediateObserver)
    vi.stubGlobal('MutationObserver', CapturingObserver)
    document.body.innerHTML = '<section id="pool"><p id="target">Original source content in this reusable post.</p></section>'
    vi.mocked(translateText).mockImplementation(async origin => origin.includes('Updated') ? '新版帖子的译文。' : '最初帖子的译文。')
    try {
      autoTranslateEnglishPage('full')
      await new Promise(resolve => setTimeout(resolve, 0))
      const target = document.querySelector<HTMLElement>('#target')!
      const pool = document.querySelector('#pool')!
      const firstId = target.getAttribute(TRANSLATED_ID_ATTR)
      const observer = CapturingObserver.instances.find(item => item.roots.includes(document.body))!
      target.remove()
      if (timing === 'separate') {
        observer.callback([{ type: 'childList', target: pool, removedNodes: [target], addedNodes: [] } as unknown as MutationRecord], observer as unknown as MutationObserver)
        expect(target.textContent).toBe('Original source content in this reusable post.')
        expect(target.hasAttribute(TRANSLATED_ATTR)).toBe(false)
      }
      target.textContent = 'Updated source content in the reused post.'
      pool.appendChild(target)
      observer.callback([{ type: 'childList', target: pool, removedNodes: timing === 'same-batch' ? [target] : [], addedNodes: [target] } as unknown as MutationRecord], observer as unknown as MutationObserver)
      await new Promise(resolve => setTimeout(resolve, 220))
      expect(target.textContent).toContain('新版帖子的译文。')
      expect(target.textContent).not.toContain('最初帖子的译文。')
      expect(target.getAttribute(TRANSLATED_ID_ATTR)).not.toBe(firstId)
      expect(translateText).toHaveBeenCalledTimes(2)
      restoreOriginalContent()
      expect(target.textContent).toBe('Updated source content in the reused post.')
    } finally { restoreOriginalContent(); vi.unstubAllGlobals() }
  })

  it('does not mistake its nested label marker for a source change when a sidebar row is reinserted', async () => {
    class ImmediateObserver {
      constructor(readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) { this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver) }
      unobserve() {}
      disconnect() {}
    }
    class CapturingObserver {
      static instances: CapturingObserver[] = []
      readonly roots: Node[] = []
      constructor(readonly callback: MutationCallback) { CapturingObserver.instances.push(this) }
      observe(root: Node) { this.roots.push(root) }
      disconnect() {}
    }
    mockConfig.translationScope = 'full'
    vi.stubGlobal('IntersectionObserver', ImmediateObserver)
    vi.stubGlobal('MutationObserver', CapturingObserver)
    document.body.innerHTML = '<nav><ul id="pool"><li id="row"><a href="/docs" style="display:flex;height:36px;line-height:24px"><span style="height:24px">Documentation</span></a></li></ul></nav>'
    vi.mocked(translateText).mockResolvedValue('文档')
    try {
      autoTranslateEnglishPage('full')
      await new Promise(resolve => setTimeout(resolve, 0))
      const host = document.querySelector<HTMLElement>('#row')!
      const pool = document.querySelector('#pool')!
      const observer = CapturingObserver.instances.find(item => item.roots.includes(document.body))!
      const translation = host.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)
      expect(translation?.closest('a')).not.toBeNull()
      host.remove()
      pool.appendChild(host)
      observer.callback([{ type: 'childList', target: pool, removedNodes: [host], addedNodes: [host] } as unknown as MutationRecord], observer as unknown as MutationObserver)
      await new Promise(resolve => setTimeout(resolve, 220))
      expect(host.querySelector(`.${BILINGUAL_CONTENT_CLASS}`)).toBe(translation)
      expect(translateText).toHaveBeenCalledTimes(1)
      restoreOriginalContent()
      expect(host.innerHTML).toBe('<a href="/docs" style="display:flex;height:36px;line-height:24px"><span style="height:24px">Documentation</span></a>')
    } finally { restoreOriginalContent(); vi.unstubAllGlobals() }
  })

  it('ignores direct flex-label wrapping with the real MutationObserver and restores the original text node', async () => {
    class ImmediateObserver {
      constructor(readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) { this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver) }
      unobserve() {}
      disconnect() {}
    }
    mockConfig.translationScope = 'full'
    vi.stubGlobal('IntersectionObserver', ImmediateObserver)
    document.body.innerHTML = '<button id="target" style="display:flex"><svg aria-hidden="true"></svg>Save changes</button>'
    const button = document.querySelector<HTMLElement>('#target')!
    const text = button.lastChild
    const original = button.innerHTML
    vi.mocked(translateText).mockResolvedValue('保存更改')
    try {
      autoTranslateEnglishPage('full')
      await new Promise(resolve => setTimeout(resolve, 220))
      expect(translateText).toHaveBeenCalledTimes(1)
      expect(button.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}`)).toHaveLength(1)
      expect(button.textContent).toBe('Save changes 保存更改')
      restoreOriginalContent()
      expect(button.innerHTML).toBe(original)
      expect(button.lastChild).toBe(text)
    } finally { restoreOriginalContent(); vi.unstubAllGlobals() }
  })

})
