import type { TranslationPriority } from '@/entrypoints/utils/translateQueue';
import {
  cacheTranslationResult,
  cancelAllTranslations,
  isTranslationCancelledError,
  translateText,
} from '@/entrypoints/utils/translateApi';
import {
  applyEbookDisplayMode,
  collectEbookTranslationUnits,
  hasAllPlaceholders,
  insertEbookTranslation,
  isUnitVisible,
  type EbookTranslationUnit,
} from './unitizer';
import { clearRateLimitStop } from '@/entrypoints/utils/rateLimitStop';
import {
  mostCommonFailureReason,
  resolveRetryAfterSeconds,
  resolveTranslationFailureReason,
  type TranslationFailureReason,
} from '@/entrypoints/utils/translationFailure';
import type { EbookDisplayMode } from './types';
import type { TranslationPromptContext } from '@/entrypoints/utils/translationPrompt';
import {
  createTranslationDiagnosticId,
  type TranslationDiagnosticContext,
} from '@/entrypoints/utils/translationDiagnostics';

export interface EbookTranslationStatus {
  total: number;
  completed: number;
  failed: number;
  running: boolean;
  /** 有失败段落时，出现最多的失败原因。 */
  failureReason?: TranslationFailureReason;
  /** 被限流时，服务建议的等待秒数。 */
  retryAfterSeconds?: number;
}

type Translate = (origin: string, context: TranslationPromptContext, options: {
  allowBatch: true;
  priority: TranslationPriority;
  stopOnRateLimit: true;
  useCache?: boolean;
  diagnostics?: TranslationDiagnosticContext;
}) => Promise<string>;

interface CoordinatorOptions {
  translate?: Translate;
  cacheTranslation?: (origin: string, result: string, context: TranslationPromptContext) => void;
  onStatus?: (status: EbookTranslationStatus) => void;
  captureLocation?: () => string | undefined;
  restoreLocation?: (cfi: string) => Promise<void> | void;
  /** 服务、模型、语言等会影响译文的配置标识；变化后不再使用此前提前译好的内容。 */
  getVariant?: () => string;
}

interface UnitTranslation {
  translated: string;
  cacheOrigin: string;
}

export type EbookRetranslationResult = 'success' | 'failed' | 'cancelled' | 'empty';

const EBOOK_CONTENT_STYLE = `
  .onlytranslate-ebook-translation { color: #3975d7 !important; margin-block: .35em .7em !important; }
  [data-onlytranslate-ebook-display="original"] [data-onlytranslate-ebook-translation] { display: none !important; }
  [data-onlytranslate-ebook-display="translation"] [data-onlytranslate-ebook-original="true"].onlytranslate-ebook-has-translation:not(td):not(th) { display: none !important; }
  [data-onlytranslate-ebook-display="translation"] td.onlytranslate-ebook-has-translation > [data-onlytranslate-ebook-original-content],
  [data-onlytranslate-ebook-display="translation"] th.onlytranslate-ebook-has-translation > [data-onlytranslate-ebook-original-content] { display: none !important; }
`;

export class EbookTranslationCoordinator {
  private generation = 0;
  private units: EbookTranslationUnit[] = [];
  private document?: Document;
  private context: TranslationPromptContext = { scene: 'ebook' };
  private status: EbookTranslationStatus = { total: 0, completed: 0, failed: 0, running: false };
  private pendingInsertions: Array<() => void> = [];
  private insertionTimer?: ReturnType<typeof setTimeout>;
  private readonly translate: Translate;
  private readonly cacheTranslation: (origin: string, result: string, context: TranslationPromptContext) => void;
  private diagnosticContext?: TranslationDiagnosticContext;
  private failureReasons: TranslationFailureReason[] = [];
  private retryAfterSeconds?: number;
  private chapterHref?: string;
  private prefetchHref?: string;
  // 保存进行中和已完成的提前翻译：换到该章时直接接上，关闭翻译缓存的用户也不会重复请求。
  private readonly prefetched = new Map<string, Promise<UnitTranslation>>();
  private readonly pendingPrefetchKeys = new Set<string>();

  constructor(private readonly options: CoordinatorOptions = {}) {
    this.translate = options.translate ?? translateText;
    this.cacheTranslation = options.cacheTranslation ?? cacheTranslationResult;
  }

  async start(
    document: Document,
    context: TranslationPromptContext,
    displayMode: EbookDisplayMode,
    chapterHref?: string,
  ): Promise<void> {
    this.enterChapter(chapterHref);
    const generation = this.generation;
    this.document = document;
    this.context = context;
    this.diagnosticContext = {
      sessionId: createTranslationDiagnosticId('ebook'),
      scene: 'ebook',
      startedAt: Date.now(),
    };
    this.installStyles(document);
    applyEbookDisplayMode(document, displayMode);
    this.units = collectEbookTranslationUnits(document);
    this.resetFailures();
    this.status = { total: this.units.length, completed: 0, failed: 0, running: this.units.length > 0 };
    this.emitStatus();

    const ordered = [...this.units].sort((left, right) => Number(isUnitVisible(right)) - Number(isUnitVisible(left)));
    await Promise.allSettled(ordered.map(unit => this.translateUnit(unit, generation)));
    if (generation !== this.generation) return;
    await this.flushInsertions();
    this.status.running = false;
    this.emitStatus();
  }

  async retranslate(): Promise<EbookRetranslationResult> {
    if (!this.document || this.units.length === 0) return 'empty';
    const previousStatus = { ...this.status, running: false };
    this.cancel();
    const generation = this.generation;
    this.diagnosticContext = {
      sessionId: createTranslationDiagnosticId('ebook'),
      scene: 'ebook',
      startedAt: Date.now(),
    };
    const ordered = [...this.units].sort((left, right) => Number(isUnitVisible(right)) - Number(isUnitVisible(left)));
    this.resetFailures();
    this.status = { total: ordered.length, completed: 0, failed: 0, running: true };
    this.emitStatus();

    const settled = await Promise.allSettled(ordered.map(async unit => {
      try {
        const result = await this.requestTranslation(unit, false);
        if (generation === this.generation) {
          this.status.completed += 1;
          this.emitStatus();
        }
        return { unit, ...result };
      } catch (error) {
        if (generation === this.generation && !isTranslationCancelledError(error)) {
          this.recordFailure(error);
          this.status.failed += 1;
          this.emitStatus();
        }
        throw error;
      }
    }));

    if (generation !== this.generation) return 'cancelled';
    const rejected = settled.filter(result => result.status === 'rejected');
    if (rejected.length > 0) {
      this.status = previousStatus;
      this.emitStatus();
      return rejected.every(result => isTranslationCancelledError(result.reason)) ? 'cancelled' : 'failed';
    }

    const translations = settled
      .filter((result): result is PromiseFulfilledResult<{
        unit: EbookTranslationUnit;
        translated: string;
        cacheOrigin: string;
      }> => result.status === 'fulfilled')
      .map(result => result.value);
    const cfi = this.options.captureLocation?.();
    translations.forEach(({ unit, translated }) => insertEbookTranslation(unit, translated));
    translations.forEach(({ cacheOrigin, translated }) => this.cacheTranslation(cacheOrigin, translated, this.context));
    await this.waitForLayout();
    if (cfi) await this.options.restoreLocation?.(cfi);
    this.status = { total: ordered.length, completed: ordered.length, failed: 0, running: false };
    this.emitStatus();
    return 'success';
  }

  /** 在后台翻译尚未打开的章节，不影响当前章节的译文和进度。 */
  async prefetch(document: Document, context: TranslationPromptContext, chapterHref: string): Promise<void> {
    this.prefetchHref = chapterHref;
    const diagnostics: TranslationDiagnosticContext = {
      sessionId: createTranslationDiagnosticId('ebook'),
      scene: 'ebook',
      startedAt: Date.now(),
    };
    await Promise.allSettled(collectEbookTranslationUnits(document).map(unit => {
      const key = this.prefetchKey(unit, context);
      const existing = this.prefetched.get(key);
      if (existing) return existing;
      const translation = this.requestTranslation(unit, true, { context, diagnostics, priority: 'background' });
      this.prefetched.set(key, translation);
      this.pendingPrefetchKeys.add(key);
      translation.then(() => {
        if (this.prefetched.get(key) === translation) this.pendingPrefetchKeys.delete(key);
      }, () => {
        if (this.prefetched.get(key) !== translation) return;
        this.pendingPrefetchKeys.delete(key);
        this.prefetched.delete(key);
      });
      return translation;
    }));
  }

  /** 该章是否已经提前翻译过，或正在提前翻译。 */
  hasPrefetched(chapterHref: string): boolean {
    return this.prefetchHref === chapterHref;
  }

  /** 只停止提前翻译，不打断正在翻译的当前章节。 */
  cancelPrefetch(): void {
    if (!this.status.running) this.cancel();
  }

  /** 关闭图书时使用：连同已提前译好的内容一起丢弃。 */
  reset(): void {
    this.cancel();
    this.chapterHref = undefined;
    this.prefetched.clear();
  }

  /** 进入正在提前翻译的章节，或重新显示当前章节时，保留这些请求；否则取消全部。 */
  private enterChapter(chapterHref: string | undefined): void {
    const isPrefetched = Boolean(chapterHref) && chapterHref === this.prefetchHref;
    const isSameChapter = Boolean(chapterHref) && chapterHref === this.chapterHref;
    if (this.status.running || (!isPrefetched && !isSameChapter)) {
      this.cancel();
    } else {
      this.generation += 1;
      this.clearInsertions();
      if (isPrefetched) this.prefetchHref = undefined;
    }
    this.chapterHref = chapterHref;
  }

  private prefetchKey(unit: EbookTranslationUnit, context: TranslationPromptContext): string {
    return JSON.stringify([
      this.options.getVariant?.() ?? '',
      context,
      unit.sourceHtml,
      unit.sourceText,
      Array.from(unit.placeholders),
    ]);
  }

  cancel(): void {
    this.generation += 1;
    this.prefetchHref = undefined;
    // 清空队列后，排队中的请求不会再有结果，不能留给之后的章节等待。
    this.pendingPrefetchKeys.forEach(key => this.prefetched.delete(key));
    this.pendingPrefetchKeys.clear();
    cancelAllTranslations();
    this.clearInsertions();
    if (this.status.running) {
      this.status.running = false;
      this.emitStatus();
    }
  }

  private clearInsertions(): void {
    if (this.insertionTimer) clearTimeout(this.insertionTimer);
    this.insertionTimer = undefined;
    this.pendingInsertions = [];
  }

  async retryFailed(): Promise<void> {
    const failed = this.units.filter(unit => unit.failed);
    if (failed.length === 0) return;
    const generation = this.generation;
    this.status.failed -= failed.length;
    this.resetFailures();
    this.status.running = true;
    this.emitStatus();
    await Promise.allSettled(failed.map(unit => this.translateUnit(unit, generation)));
    if (generation !== this.generation) return;
    await this.flushInsertions();
    this.status.running = false;
    this.emitStatus();
  }

  setDisplayMode(displayMode: EbookDisplayMode): void {
    if (this.document) applyEbookDisplayMode(this.document, displayMode);
  }

  private async translateUnit(unit: EbookTranslationUnit, generation: number): Promise<void> {
    try {
      const key = this.prefetchKey(unit, this.context);
      const prefetched = this.prefetched.get(key);
      let result = prefetched ? await prefetched.catch(() => undefined) : undefined;
      if (generation !== this.generation) return;
      // 用过即删，之后「重新翻译本章」的新译文不会被旧结果盖掉。
      if (result) this.prefetched.delete(key);
      result ??= await this.requestTranslation(unit, true);
      if (generation !== this.generation) return;
      const { translated } = result;
      this.queueInsertion(() => insertEbookTranslation(unit, translated));
      this.status.completed += 1;
      this.emitStatus();
    } catch (error) {
      if (generation !== this.generation || isTranslationCancelledError(error)) return;
      unit.failed = true;
      this.recordFailure(error);
      this.status.failed += 1;
      this.emitStatus();
    }
  }

  private async requestTranslation(
    unit: EbookTranslationUnit,
    useCache: boolean,
    request: {
      context: TranslationPromptContext;
      diagnostics?: TranslationDiagnosticContext;
      priority: TranslationPriority;
    } = {
      context: this.context,
      diagnostics: this.diagnosticContext,
      priority: isUnitVisible(unit) ? 'high' : 'background',
    },
  ): Promise<UnitTranslation> {
    const { context, diagnostics, priority } = request;
    const translateOptions = {
      allowBatch: true as const,
      priority,
      stopOnRateLimit: true as const,
      diagnostics,
      ...(useCache ? {} : { useCache: false }),
    };
    let cacheOrigin = unit.sourceHtml || unit.sourceText;
    let translated = await this.translate(cacheOrigin, context, translateOptions);
    if (!hasAllPlaceholders(translated, unit.placeholders)) {
      cacheOrigin = unit.sourceText;
      translated = await this.translate(cacheOrigin, context, translateOptions);
    }
    return { translated, cacheOrigin };
  }

  private queueInsertion(insertion: () => void): void {
    this.pendingInsertions.push(insertion);
    if (this.insertionTimer) return;
    this.insertionTimer = setTimeout(() => {
      this.insertionTimer = undefined;
      void this.flushInsertions();
    }, 100);
  }

  private async flushInsertions(): Promise<void> {
    if (this.pendingInsertions.length === 0) return;
    const cfi = this.options.captureLocation?.();
    const insertions = this.pendingInsertions.splice(0);
    insertions.forEach(insert => insert());
    const sessionId = this.diagnosticContext?.sessionId;
    if (sessionId) {
      const extensionBrowser = (globalThis as typeof globalThis & {
        browser?: { runtime?: { sendMessage?: (message: unknown) => Promise<unknown> } }
      }).browser;
      void extensionBrowser?.runtime?.sendMessage?.({
        type: 'TRANSLATION_DIAGNOSTIC_VISIBLE',
        sessionId,
      })?.catch(() => undefined);
    }
    await this.waitForLayout();
    if (cfi) await this.options.restoreLocation?.(cfi);
  }

  private async waitForLayout(): Promise<void> {
    await new Promise<void>(resolve => {
      const schedule = this.document?.defaultView?.requestAnimationFrame;
      if (schedule) schedule(() => resolve());
      else setTimeout(resolve, 0);
    });
  }

  private installStyles(document: Document): void {
    if (document.getElementById('onlytranslate-ebook-style')) return;
    const style = document.createElement('style');
    style.id = 'onlytranslate-ebook-style';
    style.textContent = EBOOK_CONTENT_STYLE;
    document.head.append(style);
  }

  /** 开始新一轮翻译：清掉上一轮的失败原因，并允许被限流的服务重新发送请求。 */
  private resetFailures(): void {
    this.failureReasons = [];
    this.retryAfterSeconds = undefined;
    clearRateLimitStop();
  }

  private recordFailure(error: unknown): void {
    this.failureReasons.push(resolveTranslationFailureReason(error));
    this.retryAfterSeconds ??= resolveRetryAfterSeconds(error);
  }

  private emitStatus(): void {
    this.options.onStatus?.({ ...this.status, failureReason: mostCommonFailureReason(this.failureReasons), retryAfterSeconds: this.retryAfterSeconds });
  }
}
