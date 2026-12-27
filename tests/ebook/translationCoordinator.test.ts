import { beforeEach, describe, expect, it, vi } from 'vitest';

const cancelAllTranslations = vi.hoisted(() => vi.fn());
vi.mock('../../entrypoints/utils/translateApi', () => ({
  cacheTranslationResult: vi.fn(),
  cancelAllTranslations,
  isTranslationCancelledError: (error: unknown) => (error as { name?: string })?.name === 'TranslationCancelledError',
  translateText: vi.fn(),
}));

import {
  EbookTranslationCoordinator,
  type EbookTranslationStatus,
} from '../../entrypoints/ebook/translationCoordinator';

function parse(html: string): Document {
  return new DOMParser().parseFromString(`<html><head></head><body>${html}</body></html>`, 'text/html');
}

const ebookContext = { scene: 'ebook' as const, title: 'Book', surroundingText: 'Chapter' };

describe('EbookTranslationCoordinator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses batch mode and prioritizes visible units', async () => {
    const document = parse('<p>Visible paragraph</p><p>Background paragraph</p>');
    const paragraphs = document.querySelectorAll('p');
    paragraphs[0].getBoundingClientRect = () => ({ top: 10, bottom: 30 } as DOMRect);
    paragraphs[1].getBoundingClientRect = () => ({ top: 5000, bottom: 5030 } as DOMRect);
    const translate = vi.fn(async (origin: string) => `译：${origin}`);
    const statuses: unknown[] = [];
    const coordinator = new EbookTranslationCoordinator({ translate, onStatus: status => statuses.push(status) });

    await coordinator.start(document, ebookContext, 'bilingual');

    expect(translate).toHaveBeenNthCalledWith(1, 'Visible paragraph', ebookContext, expect.objectContaining({ allowBatch: true, priority: 'high' }));
    expect(translate).toHaveBeenNthCalledWith(2, 'Background paragraph', ebookContext, expect.objectContaining({ allowBatch: true, priority: 'background' }));
    expect(document.querySelectorAll('[data-onlytranslate-ebook-translation]')).toHaveLength(2);
    expect(statuses.at(-1)).toEqual({ total: 2, completed: 2, failed: 0, running: false });
  });

  it('does not let a cancelled chapter write into the document', async () => {
    let resolveTranslation!: (value: string) => void;
    const translate = vi.fn(() => new Promise<string>(resolve => { resolveTranslation = resolve; }));
    const document = parse('<p>Old chapter</p>');
    const coordinator = new EbookTranslationCoordinator({ translate });

    const running = coordinator.start(document, ebookContext, 'bilingual');
    coordinator.cancel();
    resolveTranslation('旧章节译文');
    await running;

    expect(document.querySelector('[data-onlytranslate-ebook-translation]')).toBeNull();
  });

  it('tracks failures and retries only failed units', async () => {
    const document = parse('<p>First paragraph</p><p>Second paragraph</p>');
    const translate = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce('第二段')
      .mockResolvedValueOnce('第一段');
    const statuses: Array<{ failed: number; running: boolean }> = [];
    const coordinator = new EbookTranslationCoordinator({ translate, onStatus: status => statuses.push(status) });

    await coordinator.start(document, ebookContext, 'bilingual');
    expect(statuses.at(-1)).toMatchObject({ failed: 1, running: false, failureReason: 'unknown' });
    await coordinator.retryFailed();
    expect(statuses.at(-1)).toHaveProperty('failureReason', undefined);

    expect(translate).toHaveBeenCalledTimes(3);
    expect(document.querySelectorAll('[data-onlytranslate-ebook-translation]')).toHaveLength(2);
    expect(statuses.at(-1)).toMatchObject({ failed: 0, running: false });
  });

  it('keeps the translation marker style when EPUB author CSS resets div styles', async () => {
    const document = parse(`
      <style>#pg-header div { all: inherit; color: #24272d; margin-block: 1em; }</style>
      <header id="pg-header"><div>Project Gutenberg license text</div></header>
    `);
    const coordinator = new EbookTranslationCoordinator({
      translate: vi.fn(async () => '古腾堡版权说明'),
    });

    await coordinator.start(document, ebookContext, 'bilingual');

    const translation = document.querySelector<HTMLElement>('[data-onlytranslate-ebook-translation]');
    expect(translation).not.toBeNull();
    expect(document.defaultView?.getComputedStyle(translation!).color).toBe('#3975d7');
  });

  it('replaces the chapter and writes cache only after every fresh translation succeeds', async () => {
    const document = parse('<p>First paragraph</p><p>Second paragraph</p>');
    const translate = vi.fn()
      .mockResolvedValueOnce('旧译一')
      .mockResolvedValueOnce('旧译二')
      .mockResolvedValueOnce('新译一')
      .mockResolvedValueOnce('新译二');
    const cacheTranslation = vi.fn();
    const coordinator = new EbookTranslationCoordinator({ translate, cacheTranslation });

    await coordinator.start(document, ebookContext, 'bilingual');
    await expect(coordinator.retranslate()).resolves.toBe('success');

    expect(translate).toHaveBeenNthCalledWith(3, 'First paragraph', ebookContext, expect.objectContaining({
      allowBatch: true,
      priority: 'high',
      useCache: false,
    }));
    expect(translate).toHaveBeenNthCalledWith(4, 'Second paragraph', ebookContext, expect.objectContaining({
      allowBatch: true,
      priority: 'high',
      useCache: false,
    }));
    expect(Array.from(document.querySelectorAll('[data-onlytranslate-ebook-translation]')).map(node => node.textContent))
      .toEqual(['新译一', '新译二']);
    expect(cacheTranslation).toHaveBeenCalledTimes(2);
    expect(cacheTranslation).toHaveBeenNthCalledWith(1, 'First paragraph', '新译一', ebookContext);
    expect(cacheTranslation).toHaveBeenNthCalledWith(2, 'Second paragraph', '新译二', ebookContext);
  });

  it('keeps the previous chapter and cache untouched when a fresh translation fails', async () => {
    const document = parse('<p>First paragraph</p><p>Second paragraph</p>');
    const translate = vi.fn()
      .mockResolvedValueOnce('旧译一')
      .mockResolvedValueOnce('旧译二')
      .mockResolvedValueOnce('新译一')
      .mockRejectedValueOnce(new Error('翻译失败: 429 '));
    const cacheTranslation = vi.fn();
    const statuses: EbookTranslationStatus[] = [];
    const coordinator = new EbookTranslationCoordinator({
      translate,
      cacheTranslation,
      onStatus: status => statuses.push(status),
    });

    await coordinator.start(document, ebookContext, 'bilingual');
    await expect(coordinator.retranslate()).resolves.toBe('failed');

    expect(Array.from(document.querySelectorAll('[data-onlytranslate-ebook-translation]')).map(node => node.textContent))
      .toEqual(['旧译一', '旧译二']);
    expect(cacheTranslation).not.toHaveBeenCalled();
    expect(statuses.at(-1)).toEqual({ total: 2, completed: 2, failed: 0, running: false, failureReason: 'rateLimit' });
  });
});

describe('EbookTranslationCoordinator prefetch', () => {
  const chapter = () => parse('<p>Next chapter text</p>');
  const translationOf = (document: Document) => (
    document.querySelector('[data-onlytranslate-ebook-translation]')?.textContent
  );

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('translates the next chapter silently and reuses it when the chapter opens', async () => {
    const translate = vi.fn(async (origin: string) => `译：${origin}`);
    const onStatus = vi.fn();
    const coordinator = new EbookTranslationCoordinator({ translate, onStatus });
    await coordinator.prefetch(chapter(), ebookContext, 'b');
    expect(translate).toHaveBeenCalledWith('Next chapter text', ebookContext, expect.objectContaining({ priority: 'background' }));
    expect(onStatus).not.toHaveBeenCalled();
    expect(coordinator.hasPrefetched('b')).toBe(true);

    const opened = chapter();
    await coordinator.start(opened, ebookContext, 'bilingual', 'b');
    expect(translate).toHaveBeenCalledTimes(1);
    expect(translationOf(opened)).toBe('译：Next chapter text');
    expect(cancelAllTranslations).not.toHaveBeenCalled();
  });

  it('joins requests that are still running when the chapter opens', async () => {
    let finish!: (value: string) => void;
    const translate = vi.fn(() => new Promise<string>(resolve => { finish = resolve; }));
    const coordinator = new EbookTranslationCoordinator({ translate });
    void coordinator.prefetch(chapter(), ebookContext, 'b');
    const opened = chapter();
    const start = coordinator.start(opened, ebookContext, 'bilingual', 'b');
    finish('下一章');
    await start;
    expect(translate).toHaveBeenCalledTimes(1);
    expect(translationOf(opened)).toBe('下一章');
  });

  it('cancels when another chapter opens and never waits for dropped requests', async () => {
    const translate = vi.fn(async (origin: string) => `译：${origin}`);
    translate.mockImplementationOnce(() => new Promise(() => {}));
    const coordinator = new EbookTranslationCoordinator({ translate });
    void coordinator.prefetch(chapter(), ebookContext, 'b');
    const opened = chapter();
    await coordinator.start(opened, ebookContext, 'bilingual', 'z');
    expect(cancelAllTranslations).toHaveBeenCalledTimes(1);
    expect(coordinator.hasPrefetched('b')).toBe(false);
    expect(translate).toHaveBeenCalledTimes(2);
    expect(translationOf(opened)).toBe('译：Next chapter text');
  });

  it('retries failures normally and ignores results from another service', async () => {
    let variant = 'a';
    const translate = vi.fn(async (origin: string) => `译：${origin}`);
    translate.mockRejectedValueOnce(new Error('quota'));
    const coordinator = new EbookTranslationCoordinator({ translate, getVariant: () => variant });
    await coordinator.prefetch(chapter(), ebookContext, 'b');
    await coordinator.start(chapter(), ebookContext, 'bilingual', 'b');
    expect(translate).toHaveBeenCalledTimes(2);

    await coordinator.prefetch(chapter(), ebookContext, 'c');
    variant = 'b';
    await coordinator.start(chapter(), ebookContext, 'bilingual', 'c');
    expect(translate).toHaveBeenCalledTimes(4);
  });
});
