import { storage } from '@wxt-dev/storage';
import {
  DEFAULT_EBOOK_READING_LAYOUT,
  DEFAULT_READER_SETTINGS,
  EBOOK_READING_LAYOUT_LIMITS,
  type EbookDisplayMode,
  type EbookPageLayout,
  type EbookReaderSettings,
  type EbookReadingLayout,
} from './types';

const STORAGE_KEY = 'local:ebook-reader-settings';
const LAYOUT_STORAGE_KEY = 'local:ebook-reading-layout';
const DISPLAY_MODES = new Set<EbookDisplayMode>(['original', 'bilingual', 'translation']);

export async function loadReaderSettings(): Promise<EbookReaderSettings> {
  const stored = await storage.getItem<EbookReaderSettings>(STORAGE_KEY);
  return {
    fontScale: Math.min(180, Math.max(70, stored?.fontScale ?? DEFAULT_READER_SETTINGS.fontScale)),
    lineHeight: Math.min(2.6, Math.max(1.2, stored?.lineHeight ?? DEFAULT_READER_SETTINGS.lineHeight)),
    displayMode: stored?.displayMode && DISPLAY_MODES.has(stored.displayMode)
      ? stored.displayMode
      : DEFAULT_READER_SETTINGS.displayMode,
  };
}

export async function saveReaderSettings(settings: EbookReaderSettings): Promise<void> {
  await storage.setItem(STORAGE_KEY, settings);
}

function readLayoutValue(value: unknown, key: keyof EbookPageLayout): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_EBOOK_READING_LAYOUT[key];
  const { min, max } = EBOOK_READING_LAYOUT_LIMITS[key];
  return Math.min(max, Math.max(min, value));
}

export async function loadEbookReadingLayout(): Promise<EbookReadingLayout> {
  const stored = await storage.getItem<Partial<EbookReadingLayout>>(LAYOUT_STORAGE_KEY);
  return {
    paragraphGap: readLayoutValue(stored?.paragraphGap, 'paragraphGap'),
    pageWidth: readLayoutValue(stored?.pageWidth, 'pageWidth'),
    prefetchNextChapter: typeof stored?.prefetchNextChapter === 'boolean'
      ? stored.prefetchNextChapter
      : DEFAULT_EBOOK_READING_LAYOUT.prefetchNextChapter,
  };
}

export async function saveEbookReadingLayout(layout: EbookReadingLayout): Promise<void> {
  await storage.setItem(LAYOUT_STORAGE_KEY, {
    paragraphGap: layout.paragraphGap,
    pageWidth: layout.pageWidth,
    prefetchNextChapter: layout.prefetchNextChapter,
  });
}
