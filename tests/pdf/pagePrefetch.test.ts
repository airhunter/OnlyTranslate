import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import { createAppI18n } from '../../entrypoints/utils/i18n'
import PdfApp from '../../entrypoints/pdf/App.vue'

const mocks = vi.hoisted(() => ({
  config: undefined as any, stored: null as unknown, displayMode: 'bilingual',
  setItem: vi.fn(async () => {}), preparePage: vi.fn(), start: vi.fn(), prefetch: vi.fn(),
  leavePage: vi.fn(), cancel: vi.fn(), cancelPrefetch: vi.fn(), completed: 1,
}))
vi.mock('webextension-polyfill', () => ({ default: { runtime: { getURL: (path: string) => path } } }))
vi.mock('@/composables/useConfig', () => ({ useConfig: () => ({ config: ref(mocks.config), loadConfig: async () => {} }) }))
vi.mock('@/composables/useTheme', () => ({ useTheme: () => {} }))
vi.mock('@/entrypoints/utils/option', () => ({ isServiceConfigured: () => true }))
vi.mock('@/entrypoints/ebook/export', () => ({ downloadOriginalBook: vi.fn() }))
vi.mock('@/entrypoints/ebook/settings', () => ({
  loadReaderSettings: async () => ({ fontScale: 100, lineHeight: 1.7, displayMode: mocks.displayMode }),
  saveReaderSettings: async () => {},
}))
vi.mock('@wxt-dev/storage', () => ({ storage: { getItem: async () => mocks.stored, setItem: mocks.setItem } }))
vi.mock('@/entrypoints/ebook/repository', () => ({ EbookRepository: class {
  findBookBySourceUrl = async () => undefined
  close() {}
} }))
vi.mock('@/entrypoints/pdf/library', () => ({ addPdfToLibrary: vi.fn() }))
vi.mock('@/entrypoints/pdf/url', () => ({ getRequestedPdfBookId: () => undefined, getRequestedPdfSource: () => 'https://example.com/book.pdf' }))
vi.mock('@/entrypoints/pdf/layoutModelStore', () => ({
  PDF_LAYOUT_MODEL: { size: 23000000 }, pdfLayoutModelStore: { getStatus: async () => ({ installed: false }), close() {} },
}))
vi.mock('@/entrypoints/pdf/translationCoordinator', () => ({ PdfTranslationCoordinator: class {
  constructor(private readonly options: any) {}
  async start(...args: unknown[]) {
    await mocks.start(...args)
    this.options.onStatus({ total: 1, completed: mocks.completed, failed: 1 - mocks.completed, running: false })
  }
  prefetch = mocks.prefetch
  leavePage = mocks.leavePage
  cancel = mocks.cancel
  cancelPrefetch = mocks.cancelPrefetch
  reset() {}
} }))
vi.mock('@/entrypoints/pdf/readerController', () => ({
  PdfSourceError: class extends Error {},
  downloadRemotePdf: vi.fn(),
  PdfReaderController: class {
    openRemote = async () => 5
    getOutline = async () => []
    renderPage = async (pageNumber: number) => page(pageNumber)
    extractPage = async () => ({ blocks: [] })
    preparePage = mocks.preparePage
    renderThumbnail = async () => 'data:image/png;base64,'
    close() {}
  },
}))

function page(pageNumber: number) {
  return {
    pageNumber, pageCount: 5, width: 600, height: 800, layoutMode: 'heuristic',
    blocks: [{
      id: `page-${pageNumber}`, text: `Paragraph on page ${pageNumber} has enough readable prose to appear in the reading flow.`,
      x: 60, y: 100, width: 400, height: 80, kind: 'body', column: 'full', translatable: true,
    }],
  }
}

let wrapper: VueWrapper | undefined
async function openApp(): Promise<VueWrapper> {
  wrapper = mount(PdfApp, { global: { plugins: [createAppI18n('zh-CN')] } })
  await flushPromises()
  return wrapper
}
const prefetchedPages = () => mocks.preparePage.mock.calls.map(call => call[0])

describe('PDF page prefetch', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.config = reactive({ on: true, theme: 'light', uiLocale: 'zh-CN', service: 'microsoft' })
    mocks.stored = null
    mocks.displayMode = 'bilingual'
    mocks.completed = 1
    mocks.start.mockResolvedValue(undefined)
    mocks.preparePage.mockImplementation(async (pageNumber: number) => page(pageNumber))
    mocks.prefetch.mockResolvedValue(true)
    vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {})
  })
  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
    vi.restoreAllMocks()
  })

  it('waits for the current page, then prefetches one page by default', async () => {
    let finish!: () => void
    mocks.start.mockReturnValue(new Promise<void>(resolve => { finish = resolve }))
    await openApp()
    expect(mocks.start).toHaveBeenCalledTimes(1)
    expect(prefetchedPages()).toEqual([])
    finish()
    await flushPromises()
    expect(prefetchedPages()).toEqual([2])
    const [blocks, context] = mocks.prefetch.mock.calls[0]
    expect(blocks.map((block: { id: string }) => block.id)).toEqual(['page-2'])
    expect(context).toContain('2')
  })

  it.each([
    ['the option is off', { prefetchPages: 0 }, {}],
    ['the current page failed completely', null, { completed: 0 }],
    ['only the original is shown', null, { displayMode: 'original' }],
  ])('does not prefetch when %s', async (_name, stored, overrides) => {
    mocks.stored = stored
    Object.assign(mocks, overrides)
    await openApp()
    expect(prefetchedPages()).toEqual([])
  })

  it('stops after a page that failed to prefetch', async () => {
    mocks.stored = { prefetchPages: 3 }
    mocks.prefetch.mockResolvedValue(false)
    await openApp()
    expect(mocks.prefetch).toHaveBeenCalledTimes(1)
    expect(prefetchedPages()).toEqual([2])
  })

  it('remembers a changed option and applies it immediately', async () => {
    const app = await openApp()
    const select = app.get('.pdf-reading-settings__panel select')
    await select.setValue('3')
    await flushPromises()
    expect(prefetchedPages()).toEqual([2, 2, 3, 4])
    expect(mocks.setItem).toHaveBeenLastCalledWith('local:pdf-reading-layout', expect.objectContaining({ prefetchPages: 3 }))
    await select.setValue('0')
    expect(mocks.cancelPrefetch).toHaveBeenCalledTimes(1)
  })
})
