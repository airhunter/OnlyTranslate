import { beforeEach, describe, expect, it, vi } from 'vitest'

const storage = vi.hoisted(() => ({ getItem: vi.fn(), setItem: vi.fn() }))
vi.mock('@wxt-dev/storage', () => ({ storage }))

import { loadPdfReadingLayout, savePdfReadingLayout } from '../../entrypoints/pdf/settings'

describe('PDF reading layout settings', () => {
  beforeEach(() => vi.clearAllMocks())

  it.each([
    [null, { paragraphGap: 18, pageWidth: 820, prefetchPages: 1 }],
    [{ paragraphGap: 0, pageWidth: 1000 }, { paragraphGap: 0, pageWidth: 1000, prefetchPages: 1 }],
    [{ prefetchPages: 0 }, { paragraphGap: 18, pageWidth: 820, prefetchPages: 0 }],
    [{ prefetchPages: 3 }, { paragraphGap: 18, pageWidth: 820, prefetchPages: 3 }],
    [{ paragraphGap: -5, pageWidth: 9999 }, { paragraphGap: 0, pageWidth: 1400, prefetchPages: 1 }],
    [{ paragraphGap: 'wide', pageWidth: NaN, prefetchPages: 50 }, { paragraphGap: 18, pageWidth: 820, prefetchPages: 1 }],
  ])('loads %j safely', async (stored, expected) => {
    storage.getItem.mockResolvedValue(stored)
    await expect(loadPdfReadingLayout()).resolves.toEqual(expected)
  })

  it('stores PDF layout separately from the shared ebook settings', async () => {
    await savePdfReadingLayout({ paragraphGap: 10, pageWidth: 900, prefetchPages: 3 })
    expect(storage.setItem).toHaveBeenCalledWith('local:pdf-reading-layout', { paragraphGap: 10, pageWidth: 900, prefetchPages: 3 })
  })
})
