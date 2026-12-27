import type { TranslationPriority } from '@/entrypoints/utils/translateQueue'
import {
  cancelAllTranslations,
  isTranslationCancelledError,
  translateText,
} from '@/entrypoints/utils/translateApi'
import {
  createTranslationDiagnosticId,
  type TranslationDiagnosticContext,
} from '@/entrypoints/utils/translationDiagnostics'
import { resolveTranslationDirection } from '@/entrypoints/utils/translationDirection'
import {
  mostCommonFailureReason,
  resolveTranslationFailureReason,
  type TranslationFailureReason,
} from '@/entrypoints/utils/translationFailure'
import type { PdfTextBlock } from './layout'

interface PdfTranslationUnit extends PdfTextBlock {
  translationSource?: string
}

export interface PdfTranslationStatus {
  total: number
  completed: number
  failed: number
  running: boolean
  /** 有失败段落时，出现最多的失败原因。 */
  failureReason?: TranslationFailureReason
}

type Translate = (origin: string, context: string, options: {
  allowBatch: boolean
  priority: TranslationPriority
  useCache?: boolean
  sourceLangHint?: string
  targetLangHint?: string
  diagnostics?: TranslationDiagnosticContext
}) => Promise<string>

interface PdfTranslationCoordinatorOptions {
  translate?: Translate
  onTranslation?: (blockId: string, translation: string) => void
  onStatus?: (status: PdfTranslationStatus) => void
  /** 服务、模型等会影响译文的配置标识；变化后不再使用此前提前译好的内容。 */
  getVariant?: () => string
}

const ACADEMIC_ACRONYM = /\b(?!PDFMATH\d+\b)[A-Z]{2,}[A-Z0-9]*s?\b/g

function translationSource(block: PdfTranslationUnit): string {
  return block.translationSource ?? block.mathSource ?? block.text
}

function protectInlineMath(block: PdfTranslationUnit): {
  source: string
  restore: (translation: string) => string
} {
  const expressions = block.inlineMath ?? []
  let protectedSource = translationSource(block)
  expressions.forEach((expression, index) => {
    protectedSource = protectedSource.replaceAll(expression.token, `{{PDFMATH${index}}}`)
  })
  return {
    source: protectedSource,
    restore: (translation) => {
      let restored = translation
      expressions.forEach((expression, index) => {
        const marker = `{{PDFMATH${index}}}`
        if (!restored.includes(marker)) throw new Error(`Translation removed inline math marker ${index}`)
        restored = restored.replaceAll(marker, expression.token)
      })
      return restored
    },
  }
}

function protectAcademicAcronyms(source: string): { source: string, restore: (translation: string) => string } {
  const terms: string[] = []
  const protectedSource = source.replace(ACADEMIC_ACRONYM, term => {
    const token = `{{PDFTERM${terms.length}}}`
    terms.push(term)
    return token
  })
  return {
    source: protectedSource,
    restore: translation => terms.reduce(
      (restored, term, index) => restored.replaceAll(`{{PDFTERM${index}}}`, term),
      translation,
    ),
  }
}

function normalizeHeadingTranslation(block: PdfTextBlock, translation: string): string {
  if (block.kind === 'heading' && /^abstract$/i.test(block.text.trim()) && /^抽象的?$/u.test(translation.trim())) {
    return '摘要'
  }
  return translation
}

function isLikelyUntranslated(source: string, translation: string, targetLang: string): boolean {
  const normalizedSource = source.replace(/\s+/g, ' ').trim()
  const normalizedTranslation = translation.replace(/\s+/g, ' ').trim()
  const sourceWords = normalizedSource.match(/[\p{L}\p{N}]+/gu)?.length ?? 0
  if (normalizedSource === normalizedTranslation) return normalizedSource.length >= 20 || sourceWords >= 3

  const sourceLatin = normalizedSource.match(/\p{Script=Latin}/gu)?.length ?? 0
  const translatedLatin = normalizedTranslation.match(/\p{Script=Latin}/gu)?.length ?? 0
  if (sourceLatin < 20 || translatedLatin < 12) return false
  if (/^zh\b/i.test(targetLang)) return !/[\p{Script=Han}]/u.test(normalizedTranslation)
  if (/^ja\b/i.test(targetLang)) return !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(normalizedTranslation)
  if (/^ko\b/i.test(targetLang)) return !/[\p{Script=Hangul}]/u.test(normalizedTranslation)
  return false
}

export class PdfTranslationCoordinator {
  private generation = 0
  private readonly translate: Translate
  private status: PdfTranslationStatus = { total: 0, completed: 0, failed: 0, running: false }
  private failureReasons: TranslationFailureReason[] = []
  private currentContext?: string
  private prefetchGeneration = 0
  private readonly prefetchContexts = new Set<string>()
  // 保存进行中和已完成的提前翻译：翻到该页时直接接上，关闭翻译缓存的用户也不会重复请求。
  private readonly prefetched = new Map<string, Promise<string>>()
  private readonly pendingPrefetchKeys = new Set<string>()

  constructor(private readonly options: PdfTranslationCoordinatorOptions = {}) {
    this.translate = options.translate ?? translateText
  }

  async start(blocks: PdfTranslationUnit[], context: string, pageUrl?: string): Promise<void> {
    this.leavePage(context)
    this.currentContext = context
    const generation = this.generation
    const units = blocks.filter(block => block.translatable)
    const direction = resolveTranslationDirection(units
      .map(block => translationSource(block))
      .join('\n'))
    const diagnostics: TranslationDiagnosticContext = {
      sessionId: createTranslationDiagnosticId('pdf'),
      scene: 'pdf',
      startedAt: Date.now(),
      pageUrl,
    }
    this.failureReasons = []
    this.status = { total: units.length, completed: 0, failed: 0, running: units.length > 0 }
    this.emitStatus()

    await Promise.allSettled(units.map(async block => {
      try {
        const prefetched = this.prefetched.get(this.prefetchKey(block, context, direction))
        let restored = prefetched ? await prefetched.catch(() => undefined) : undefined
        if (generation !== this.generation) return
        // 没有提前翻译，或提前翻译失败时，按普通流程翻译。
        restored ??= await this.translateBlock(block, context, direction, diagnostics, 'high')
        if (generation !== this.generation) return
        const translation = normalizeHeadingTranslation(block, restored)
        this.options.onTranslation?.(block.id, translation)
        this.status.completed += 1
        this.emitStatus()
      }
      catch (error) {
        if (generation !== this.generation || isTranslationCancelledError(error)) return
        this.failureReasons.push(resolveTranslationFailureReason(error))
        this.status.failed += 1
        this.emitStatus()
      }
    }))

    if (generation !== this.generation) return
    this.status.running = false
    this.emitStatus()
  }

  /**
   * 在后台翻译尚未打开的页面，不影响当前页的译文和进度。
   * 返回 false 表示已被取消，或整页都失败、不适合继续往后翻译。
   */
  async prefetch(blocks: PdfTranslationUnit[], context: string, pageUrl?: string): Promise<boolean> {
    const generation = this.prefetchGeneration
    this.prefetchContexts.add(context)
    const units = blocks.filter(block => block.translatable)
    const direction = resolveTranslationDirection(units
      .map(block => translationSource(block))
      .join('\n'))
    const diagnostics: TranslationDiagnosticContext = {
      sessionId: createTranslationDiagnosticId('pdf'),
      scene: 'pdf',
      startedAt: Date.now(),
      pageUrl,
    }
    const results = await Promise.allSettled(units.map(block => {
      const key = this.prefetchKey(block, context, direction)
      const existing = this.prefetched.get(key)
      if (existing) return existing
      const translation = this.translateBlock(block, context, direction, diagnostics, 'background')
      this.prefetched.set(key, translation)
      this.pendingPrefetchKeys.add(key)
      translation.then(() => {
        if (this.prefetched.get(key) === translation) this.pendingPrefetchKeys.delete(key)
      }, () => {
        if (this.prefetched.get(key) !== translation) return
        this.pendingPrefetchKeys.delete(key)
        this.prefetched.delete(key)
      })
      return translation
    }))
    if (generation !== this.prefetchGeneration) return false
    return !results.length || results.some(result => result.status === 'fulfilled')
  }

  /** 翻到正在提前翻译的页面时保留这些请求，否则取消全部。 */
  leavePage(nextContext: string): void {
    const keepsPrefetch = !this.status.running
      && (this.prefetchContexts.has(nextContext) || this.currentContext === nextContext)
    if (keepsPrefetch) this.generation += 1
    else this.cancel()
  }

  /** 只停止提前翻译，不打断正在翻译的当前页。 */
  cancelPrefetch(): void {
    if (!this.status.running) this.cancel()
  }

  /** 换文档时使用：连同已提前译好的内容一起丢弃。 */
  reset(): void {
    this.cancel()
    this.currentContext = undefined
    this.prefetched.clear()
  }

  private prefetchKey(
    block: PdfTranslationUnit,
    context: string,
    direction: { sourceLang: string, targetLang: string },
  ): string {
    return JSON.stringify([
      this.options.getVariant?.() ?? '',
      context,
      direction.sourceLang,
      direction.targetLang,
      translationSource(block),
    ])
  }

  private async translateBlock(
    block: PdfTranslationUnit,
    context: string,
    direction: { sourceLang: string, targetLang: string },
    diagnostics: TranslationDiagnosticContext,
    priority: TranslationPriority,
  ): Promise<string> {
    const protectedMath = protectInlineMath(block)
    const protectedText = protectAcademicAcronyms(protectedMath.source)
    const requestOptions = {
      allowBatch: true,
      priority,
      sourceLangHint: direction.sourceLang,
      targetLangHint: direction.targetLang,
      diagnostics,
    }
    let translated = await this.translate(protectedText.source, context, requestOptions)
    let restored = protectedMath.restore(protectedText.restore(translated))
    if (isLikelyUntranslated(translationSource(block), restored, direction.targetLang)) {
      translated = await this.translate(protectedText.source, context, {
        ...requestOptions,
        allowBatch: false,
        useCache: false,
      })
      restored = protectedMath.restore(protectedText.restore(translated))
    }
    if (isLikelyUntranslated(translationSource(block), restored, direction.targetLang)) {
      throw new Error('Translation service returned the source text')
    }
    return restored
  }

  cancel(): void {
    this.generation += 1
    this.prefetchGeneration += 1
    this.prefetchContexts.clear()
    // 清空队列后，排队中的请求不会再有结果，不能留给之后的页面等待。
    this.pendingPrefetchKeys.forEach(key => this.prefetched.delete(key))
    this.pendingPrefetchKeys.clear()
    cancelAllTranslations()
    if (!this.status.running) return
    this.status.running = false
    this.emitStatus()
  }

  private emitStatus(): void {
    this.options.onStatus?.({ ...this.status, failureReason: mostCommonFailureReason(this.failureReasons) })
  }
}
