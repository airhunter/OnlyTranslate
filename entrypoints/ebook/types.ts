export type EbookFormat = 'epub' | 'pdf';
export type EbookSourceType = 'local' | 'remote';

export interface EbookRecord {
  bookId: string;
  fileBlob: Blob;
  filename: string;
  fileSize: number;
  title: string;
  author: string;
  coverBlob?: Blob;
  format?: EbookFormat;
  sourceType?: EbookSourceType;
  sourceUrl?: string;
  addedAt: number;
  lastOpenedAt: number;
}

export interface EbookImportMetadata {
  title: string;
  author: string;
  coverBlob?: Blob;
}

export interface ReadingState {
  bookId: string;
  cfi?: string;
  chapterHref?: string;
  pageNumber?: number;
  percentage: number;
  updatedAt: number;
}

export interface Bookmark {
  id: string;
  bookId: string;
  cfi: string;
  chapterHref?: string;
  chapterLabel?: string;
  excerpt?: string;
  createdAt: number;
}

export interface StorageEstimate {
  usage: number;
  quota: number;
  persisted: boolean;
}

export type EbookDisplayMode = 'original' | 'bilingual' | 'translation';

export interface EbookReaderSettings {
  fontScale: number;
  lineHeight: number;
  displayMode: EbookDisplayMode;
}

export const DEFAULT_READER_SETTINGS: EbookReaderSettings = {
  fontScale: 100,
  lineHeight: 1.7,
  displayMode: 'bilingual',
};

/** 仅用于 EPUB；PDF 的段间距和页面宽度单独记忆，见 pdf/settings.ts。 */
export interface EbookPageLayout {
  /** null 表示沿用书籍自带的段落样式。 */
  paragraphGap: number | null;
  /** null 表示铺满阅读区。 */
  pageWidth: number | null;
}

export interface EbookReadingLayout extends EbookPageLayout {
  /** 本章译完并读过一半后，在后台提前翻译下一章。 */
  prefetchNextChapter: boolean;
}

export const EBOOK_READING_LAYOUT_LIMITS = {
  paragraphGap: { min: 0, max: 48, step: 2 },
  pageWidth: { min: 560, max: 1400, step: 20 },
} as const;

export const DEFAULT_EBOOK_READING_LAYOUT: Readonly<EbookReadingLayout> = {
  paragraphGap: null,
  pageWidth: null,
  prefetchNextChapter: true,
};

export type EbookMetadataExtractor = (data: ArrayBuffer, file: File) => Promise<EbookImportMetadata>;

export function getEbookFormat(record: Pick<EbookRecord, 'filename' | 'fileBlob' | 'format'>): EbookFormat {
  if (record.format) return record.format;
  return record.filename.toLocaleLowerCase().endsWith('.pdf') || record.fileBlob.type === 'application/pdf'
    ? 'pdf'
    : 'epub';
}
