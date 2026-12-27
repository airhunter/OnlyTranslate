import { beforeEach, describe, expect, it, vi } from 'vitest';

const getItem = vi.hoisted(() => vi.fn());
const setItem = vi.hoisted(() => vi.fn());

vi.mock('@wxt-dev/storage', () => ({
  storage: { getItem, setItem },
}));

import {
  loadEbookReadingLayout,
  loadReaderSettings,
  saveEbookReadingLayout,
  saveReaderSettings,
} from '../../entrypoints/ebook/settings';

describe('ebook reader settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('migrates existing settings to the independent bilingual display mode', async () => {
    getItem.mockResolvedValue({ fontScale: 120, lineHeight: 2 });

    await expect(loadReaderSettings()).resolves.toEqual({
      fontScale: 120,
      lineHeight: 2,
      displayMode: 'bilingual',
    });
  });

  it('keeps a valid independent display mode and persists it with reader settings', async () => {
    getItem.mockResolvedValue({ fontScale: 120, lineHeight: 2, displayMode: 'original' });
    const settings = await loadReaderSettings();

    expect(settings.displayMode).toBe('original');
    await saveReaderSettings(settings);
    expect(setItem).toHaveBeenCalledWith('local:ebook-reader-settings', settings);
  });

  it('falls back from an invalid stored display mode', async () => {
    getItem.mockResolvedValue({ fontScale: 100, lineHeight: 1.7, displayMode: 'unknown' });

    await expect(loadReaderSettings()).resolves.toMatchObject({ displayMode: 'bilingual' });
  });

  it.each([
    [null, { paragraphGap: null, pageWidth: null }],
    [{ paragraphGap: 0, pageWidth: 760 }, { paragraphGap: 0, pageWidth: 760 }],
    [{ paragraphGap: 900, pageWidth: 10 }, { paragraphGap: 48, pageWidth: 560 }],
    [{ paragraphGap: 'wide', pageWidth: NaN }, { paragraphGap: null, pageWidth: null }],
  ])('loads the EPUB layout %j safely', async (stored, expected) => {
    getItem.mockResolvedValue(stored);
    await expect(loadEbookReadingLayout()).resolves.toEqual(expected);
  });

  it('stores the EPUB layout separately from the PDF layout and shared settings', async () => {
    await saveEbookReadingLayout({ paragraphGap: 12, pageWidth: null });
    expect(setItem).toHaveBeenCalledWith('local:ebook-reading-layout', { paragraphGap: 12, pageWidth: null });
  });
});
