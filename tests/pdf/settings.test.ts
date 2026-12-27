import { beforeEach, describe, expect, it, vi } from 'vitest'

const storage = vi.hoisted(() => ({ getItem: vi.fn(), setItem: vi.fn() }))
vi.mock('@wxt-dev/storage', () => ({ storage }))

import { loadPdfReadingLayout, savePdfReadingLayout } from '../../entrypoints/pdf/settings'

describe('PDF reading layout settings', () => {
  beforeEach(() => vi.clearAllMocks())

  it.each([
    [null, { paragraphGap: 18, pageWidth: 820 }],
    [{ paragraphGap: 0, pageWidth: 1000 }, { paragraphGap: 0, pageWidth: 1000 }],
    [{ paragraphGap: -5, pageWidth: 9999 }, { paragraphGap: 0, pageWidth: 1400 }],
    [{ paragraphGap: 'wide', pageWidth: NaN }, { paragraphGap: 18, pageWidth: 820 }],
  ])('loads %j safely', async (stored, expected) => {
    storage.getItem.mockResolvedValue(stored)
    await expect(loadPdfReadingLayout()).resolves.toEqual(expected)
  })

  it('stores PDF layout separately from the shared ebook settings', async () => {
    await savePdfReadingLayout({ paragraphGap: 10, pageWidth: 900 })
    expect(storage.setItem).toHaveBeenCalledWith('local:pdf-reading-layout', { paragraphGap: 10, pageWidth: 900 })
  })
})
