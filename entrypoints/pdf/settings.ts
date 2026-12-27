import { storage } from '@wxt-dev/storage'

const STORAGE_KEY = 'local:pdf-reading-layout'

/** 仅用于 PDF 阅读流；字号和行距与电子书共用，见 ebook/settings.ts。 */
export interface PdfReadingLayout {
  paragraphGap: number
  pageWidth: number
  /** 当前页译完后，在后台提前翻译的后续页数；0 表示关闭。 */
  prefetchPages: PdfPrefetchPages
}

export const PDF_PREFETCH_PAGE_OPTIONS = [0, 1, 3] as const
export type PdfPrefetchPages = typeof PDF_PREFETCH_PAGE_OPTIONS[number]

export const PDF_READING_LAYOUT_LIMITS = {
  paragraphGap: { min: 0, max: 48, step: 2 },
  pageWidth: { min: 560, max: 1400, step: 20 },
} as const

export const DEFAULT_PDF_READING_LAYOUT: Readonly<PdfReadingLayout> = { paragraphGap: 18, pageWidth: 820, prefetchPages: 1 }

function readValue(value: unknown, key: keyof typeof PDF_READING_LAYOUT_LIMITS): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_PDF_READING_LAYOUT[key]
  const { min, max } = PDF_READING_LAYOUT_LIMITS[key]
  return Math.min(max, Math.max(min, value))
}

export async function loadPdfReadingLayout(): Promise<PdfReadingLayout> {
  const stored = await storage.getItem<Partial<PdfReadingLayout>>(STORAGE_KEY)
  return {
    paragraphGap: readValue(stored?.paragraphGap, 'paragraphGap'),
    pageWidth: readValue(stored?.pageWidth, 'pageWidth'),
    prefetchPages: PDF_PREFETCH_PAGE_OPTIONS.find(pages => pages === stored?.prefetchPages)
      ?? DEFAULT_PDF_READING_LAYOUT.prefetchPages,
  }
}

export async function savePdfReadingLayout(layout: PdfReadingLayout): Promise<void> {
  await storage.setItem(STORAGE_KEY, {
    paragraphGap: layout.paragraphGap,
    pageWidth: layout.pageWidth,
    prefetchPages: layout.prefetchPages,
  })
}
