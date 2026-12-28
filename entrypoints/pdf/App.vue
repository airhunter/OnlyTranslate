<template>
  <main class="pdf-shell" :data-display="displayMode" :data-preview="previewOpen" :data-navigation-open="navigationOpen" :data-navigation-collapsed="sidebarHidden" :style="readerStyle">
    <header class="reader-toolbar pdf-reader-toolbar">
      <button class="icon-button" :aria-label="t('ebook.backToLibrary')" @click="openLibrary">←</button>
      <button
        v-if="pageCount"
        type="button"
        class="icon-button pdf-navigation-toggle"
        :title="t(navigationVisible ? 'pdf.hideNavigation' : 'pdf.showNavigation')"
        :aria-label="t('pdf.pageNavigation')"
        :aria-expanded="navigationVisible"
        aria-controls="pdf-navigation"
        @click="toggleNavigation"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
          <path d="M9.5 4.5v15" />
        </svg>
      </button>
      <div class="pdf-file-mark" aria-hidden="true">PDF</div>
      <div class="reader-title pdf-reader-title">
        <strong>{{ documentTitle }}</strong>
        <span v-if="pageCount">{{ t('pdf.pageProgress', { page: pageNumber, total: pageCount }) }}</span>
        <span v-else>{{ sourceLabel }}</span>
      </div>

      <div v-if="pageCount" class="translation-status" :class="{ 'translation-status--warning': translationNotice }">
        <span v-if="translationNotice">{{ translationNotice }}</span>
        <span v-else-if="translationStatus.running">{{ t('pdf.translating', translationStatus) }}</span>
        <span v-else>{{ t('pdf.translationComplete', translationStatus) }}</span>
      </div>

      <div class="toolbar-controls pdf-toolbar-controls">
        <button
          v-if="pageCount && !libraryBook"
          class="library-button library-button--add"
          :disabled="addingToLibrary"
          @click="addToLibrary"
        >
          <span aria-hidden="true">＋</span>
          {{ addingToLibrary ? t('common.processing') : t('pdf.addToLibrary') }}
        </button>
        <button
          v-else-if="pageCount"
          class="library-button library-button--remove"
          :disabled="removingFromLibrary"
          @click="removeFromLibrary"
        >
          <span aria-hidden="true">✓</span>
          {{ removingFromLibrary ? t('common.processing') : t('pdf.removeFromLibrary') }}
        </button>
        <details ref="layoutModelControl" v-if="pageCount" class="pdf-layout-model-control" :class="`pdf-layout-model-control--${layoutModelStatusKind}`">
          <summary :title="layoutModelStatusLabel">
            <span class="pdf-layout-model-control__icon" aria-hidden="true">{{ layoutModelState.installed ? '✓' : layoutModelState.busy ? '…' : '↓' }}</span>
            <span class="pdf-layout-model-control__copy">
              <strong>{{ layoutModelStatusLabel }}</strong>
              <small>{{ layoutModelStatusDetail }}</small>
            </span>
          </summary>
          <div class="pdf-layout-model-control__panel">
            <strong>{{ layoutModelStatusLabel }}</strong>
            <p>{{ layoutModelNotice }}</p>
            <button :disabled="layoutModelState.busy" @click="toggleLayoutModel">
              {{ layoutModelActionLabel }}
            </button>
          </div>
        </details>
        <div v-if="pageCount" class="pdf-display-switch" :aria-label="t('ebook.displayMode')">
          <button
            :class="{ 'pdf-display-switch__button--active': displayMode === 'semantic' }"
            @click="setDisplayMode('semantic')"
          >{{ t('ebook.displayBilingual') }}</button>
          <button
            :class="{ 'pdf-display-switch__button--active': displayMode === 'translation' }"
            @click="setDisplayMode('translation')"
          >{{ t('ebook.displayTranslation') }}</button>
          <button
            :class="{ 'pdf-display-switch__button--active': displayMode === 'original' }"
            @click="setDisplayMode('original')"
          >{{ t('ebook.displayOriginal') }}</button>
        </div>
        <button class="control-button" @click="cycleTheme">{{ t('ebook.theme') }} · {{ themeLabel }}</button>
        <details v-if="pageCount" class="pdf-reading-settings">
          <summary class="control-button" :title="t('pdf.readingSettings')" :aria-label="t('pdf.readingSettings')">
            <b aria-hidden="true">Aa</b><span>{{ t('pdf.readingSettings') }}</span>
          </summary>
          <div class="pdf-reading-settings__panel">
              <label>
                <span>{{ t('ebook.fontSize') }}</span>
                <input v-model.number="readerSettings.fontScale" type="range" min="70" max="180" step="5" @change="savePdfReaderSettings" />
                <output>{{ readerSettings.fontScale }}%</output>
              </label>
              <label>
                <span>{{ t('pdf.lineSpacing') }}</span>
                <input v-model.number="readerSettings.lineHeight" type="range" min="1.2" max="2.6" step="0.1" @change="savePdfReaderSettings" />
                <output>{{ readerSettings.lineHeight.toFixed(1) }}</output>
              </label>
              <label>
                <span>{{ t('pdf.paragraphSpacing') }}</span>
                <input v-model.number="readingLayout.paragraphGap" type="range" :min="layoutLimits.paragraphGap.min" :max="layoutLimits.paragraphGap.max" :step="layoutLimits.paragraphGap.step" @change="savePdfReadingLayout(readingLayout)" />
                <output>{{ readingLayout.paragraphGap }}px</output>
              </label>
              <label>
                <span>{{ t('pdf.pageWidth') }}</span>
                <input v-model.number="readingLayout.pageWidth" type="range" :min="layoutLimits.pageWidth.min" :max="layoutLimits.pageWidth.max" :step="layoutLimits.pageWidth.step" @change="savePdfReadingLayout(readingLayout)" />
                <output>{{ readingLayout.pageWidth }}px</output>
              </label>
              <label :title="t('pdf.prefetchHint')">
                <span>{{ t('pdf.prefetch') }}</span>
                <select v-model.number="readingLayout.prefetchPages" @change="savePdfReadingLayout(readingLayout)">
                  <option :value="0">{{ t('pdf.prefetchOff') }}</option>
                  <option :value="1">{{ t('pdf.prefetchOnePage') }}</option>
                  <option :value="3">{{ t('pdf.prefetchThreePages') }}</option>
                </select>
              </label>
              <p class="pdf-reading-settings__hint">{{ t('pdf.prefetchHint') }}</p>
            <button type="button" class="control-button" @click="resetReadingSettings">{{ t('pdf.resetReadingSettings') }}</button>
          </div>
        </details>
        <details class="reader-shortcuts">
          <summary class="icon-button reader-shortcuts__trigger" :title="t('ebook.keyboardShortcuts')" :aria-label="t('ebook.keyboardShortcuts')">
            <svg class="reader-shortcuts__icon" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
              <path d="M6 9h.01M9 9h.01M12 9h.01M15 9h.01M18 9h.01M6 12.5h.01M9 12.5h.01M12 12.5h.01M15 12.5h.01M18 12.5h.01M7 16h10" />
            </svg>
          </summary>
          <div class="reader-shortcuts__panel">
            <strong>{{ t('ebook.keyboardShortcuts') }}</strong>
            <dl>
              <div class="reader-shortcut-row"><dt><kbd>←</kbd><kbd>→</kbd></dt><dd>{{ t('pdf.shortcutPageSwitch') }}</dd></div>
              <div class="reader-shortcut-row"><dt><kbd>PgUp</kbd><kbd>PgDn</kbd></dt><dd>{{ t('ebook.shortcutPageNavigation') }}</dd></div>
              <div class="reader-shortcut-row"><dt><kbd>Ctrl / ⌘</kbd><span>+</span><kbd>{{ t('pdf.mouseWheel') }}</kbd></dt><dd>{{ t('pdf.shortcutOriginalZoom') }}</dd></div>
              <div class="reader-shortcut-row"><dt><kbd>Space</kbd></dt><dd>{{ t('ebook.shortcutScrollDown') }}</dd></div>
              <div class="reader-shortcut-row"><dt><kbd>Shift</kbd><span aria-hidden="true">+</span><kbd>Space</kbd></dt><dd>{{ t('ebook.shortcutScrollUp') }}</dd></div>
            </dl>
          </div>
        </details>

        <details class="reader-more-actions">
          <summary class="icon-button reader-more-actions__trigger" :title="t('popup.moreActions')" :aria-label="t('popup.moreActions')">⋯</summary>
          <div class="reader-more-actions__panel">
            <button v-if="pageCount" :disabled="exportingOriginal" @click="exportOriginalPdf">
              {{ exportingOriginal ? t('common.processing') : t('ebook.exportOriginal') }}
            </button>
            <button @click="chooseLocalFile">{{ t('pdf.openLocal') }}</button>
          </div>
        </details>
        <input ref="fileInput" class="visually-hidden" type="file" accept=".pdf,application/pdf" @change="openLocalFile" />
      </div>
    </header>

    <TranslationFailureNotice v-if="pageCount && shouldTranslatePdfMode(displayMode)" :status="translationStatus" :config="config" @retry="retryFailed" />

    <div v-if="libraryNotice" class="pdf-library-notice" role="status">
      <span>{{ libraryNotice }}</span>
      <button :aria-label="t('pdf.dismissNotice')" @click="clearLibraryNotice">×</button>
    </div>

    <section v-if="!pageCount && !loadingDocument" class="pdf-empty">
      <div class="pdf-empty__icon">PDF</div>
      <h1>{{ t('pdf.emptyTitle') }}</h1>
      <p>{{ errorMessage || t('pdf.emptyDescription') }}</p>
      <button @click="chooseLocalFile">{{ t('pdf.openLocal') }}</button>
    </section>

    <section v-else-if="loadingDocument" class="pdf-empty" role="status">
      <div class="pdf-spinner" />
      <h1>{{ t('pdf.loadingDocument') }}</h1>
      <p>{{ sourceLabel }}</p>
    </section>

    <section v-else class="pdf-workspace" aria-keyshortcuts="ArrowLeft ArrowRight">
      <aside id="pdf-navigation" ref="navigationPanel" class="pdf-navigation" :aria-label="t('pdf.pageNavigation')">
        <div class="pdf-navigation__header">
          <div class="pdf-navigation__switch">
            <button type="button" :aria-pressed="navigationTab === 'outline'" @click="selectNavigationTab('outline')">{{ t('ebook.toc') }}</button>
            <button type="button" :aria-pressed="navigationTab === 'pages'" @click="selectNavigationTab('pages')">{{ t('pdf.thumbnailPages') }}</button>
          </div>
          <button
            v-if="usesSemanticLayout"
            type="button"
            class="pdf-original-toggle"
            :class="{ 'pdf-original-toggle--active': previewOpen }"
            :title="previewOpen ? t('pdf.hidePreview') : t('pdf.showPreview')"
            :aria-label="previewOpen ? t('pdf.hidePreview') : t('pdf.showPreview')"
            :aria-pressed="previewOpen"
            @click="toggleOriginalPreview()"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
              <circle cx="12" cy="12" r="2.6" />
              <path v-if="!previewOpen" d="m4 4 16 16" />
            </svg>
          </button>
        </div>
        <div v-show="navigationTab === 'outline'" class="pdf-outline-panel">
          <p v-if="loadingOutline" class="pdf-navigation__notice" role="status">{{ t('pdf.loadingOutline') }}</p>
          <p v-else-if="outlineError" class="pdf-navigation__notice" role="status">{{ outlineError }}</p>
          <p v-else-if="!outlineItems.length" class="pdf-navigation__notice">{{ t('pdf.noOutline') }}</p>
          <PdfOutline v-else :items="outlineItems" :active-id="activeOutlineId" @select="navigateToOutline" />
          <p v-if="outlineNavigationError" class="pdf-navigation__notice" role="status">{{ outlineNavigationError }}</p>
        </div>
        <div v-show="navigationTab === 'pages'" ref="thumbnailPanel" class="pdf-page-thumbnails" :aria-label="t('pdf.thumbnailPages')">
          <button
            v-for="thumbnailPage in thumbnailPages"
            :key="thumbnailPage"
            :ref="element => registerThumbnailElement(thumbnailPage, element)"
            :data-thumbnail-page="thumbnailPage"
            :class="{ 'pdf-page-thumbnail--active': thumbnailPage === pageNumber }"
            :aria-current="thumbnailPage === pageNumber ? 'page' : undefined"
            :aria-label="t('pdf.pageContext', { page: thumbnailPage })"
            @click="goToPage(thumbnailPage)"
            @dblclick.prevent="toggleOriginalPreview(thumbnailPage)"
          >
            <span class="pdf-page-thumbnail__number">{{ thumbnailPage }}</span>
            <img v-if="thumbnailUrls.get(thumbnailPage)" :src="thumbnailUrls.get(thumbnailPage)" alt="" />
            <span v-else class="pdf-page-thumbnail__placeholder" aria-hidden="true" />
          </button>
        </div>
      </aside>
      <div ref="originalPanel" class="pdf-original-panel" @wheel="handleOriginalWheel">
        <span v-if="originalZoom !== 1" class="pdf-original-zoom-indicator" aria-live="polite">
          {{ Math.round(originalZoom * 100) }}%
        </span>
        <div v-if="displayMode === 'overlay'" class="pdf-overlay-status">
          <span>{{ t('pdf.layoutOverlay') }}</span>
          <strong v-if="translationStatus.running">
            {{ t('pdf.translating', translationStatus) }}
          </strong>
          <strong v-else>
            {{ t('pdf.translationComplete', translationStatus) }}
          </strong>
          <small>{{ translationNotice || t('pdf.layoutOverlayHint') }}</small>
        </div>
        <div v-if="loadingPage" class="pdf-page-loading">{{ t('pdf.loadingPage') }}</div>
        <div
          class="pdf-page"
          :style="{ width: `${renderedWidth}px`, height: `${renderedHeight}px` }"
        >
          <canvas ref="canvas" />
          <button
            v-for="block in blocks"
            :key="block.id"
            type="button"
            class="pdf-source-region"
            :data-block-id="block.id"
            :class="{ 'pdf-source-region--active': isSourceRegionActive(block) }"
            :style="sourceRegionStyle(block)"
            :aria-label="block.text"
            @mouseenter="highlightedBlockId = block.id"
            @mouseleave="highlightedBlockId = ''"
            @focus="highlightedBlockId = block.id"
          />
          <div ref="overlayLayer" class="pdf-translation-overlay" aria-live="polite">
            <div
              v-for="block in translatedOverlayBlocks"
              :key="`overlay-${block.id}`"
              class="pdf-translation-overlay__block"
              :class="`pdf-translation-overlay__block--${block.kind}`"
              :style="overlayBlockStyle(block)"
              :title="block.text"
            >
              <span
                class="pdf-translation-overlay__text"
                :data-base-size="overlayFontSize(block)"
              >{{ block.translation }}</span>
            </div>
          </div>
        </div>
      </div>

      <div
        v-if="usesSemanticLayout && previewOpen"
        class="pdf-pane-resizer"
        role="separator"
        tabindex="0"
        aria-orientation="vertical"
        :aria-label="t('pdf.resizePanes')"
        @pointerdown="startPaneResize"
        @keydown.left.prevent="resizeOriginalPaneBy(-24)"
        @keydown.right.prevent="resizeOriginalPaneBy(24)"
      ><span aria-hidden="true" /></div>

      <article ref="translationPanel" class="pdf-translation-panel">
        <div class="pdf-block-list">
          <template v-for="block in readingBlocks" :key="block.id">
            <figure
              v-if="block.kind === 'visual'"
              class="pdf-block pdf-block--visual"
              :data-reading-block-id="block.id"
              :class="{ 'pdf-block--active': highlightedBlockId === block.id }"
              @click="focusBlock(block)"
            >
              <img
                v-if="block.imageUrl"
                :src="block.imageUrl"
                :alt="visualBlockLabel(block)"
                :style="visualBlockStyle(block)"
                tabindex="0"
                @dblclick.stop.prevent="openVisualLightbox(block)"
                @keydown.enter.prevent="openVisualLightbox(block)"
              />
            </figure>
            <section
              v-else
              class="pdf-block"
              :data-reading-block-id="block.id"
              :class="[`pdf-block--${block.kind}`, { 'pdf-block--active': highlightedBlockId === block.id }]"
              @mouseenter="highlightedBlockId = block.id"
              @mouseleave="highlightedBlockId = ''"
              @click="focusBlock(block)"
            >
              <span v-if="block.continuesFromPreviousPage" class="pdf-block__continuity">
                {{ t('pdf.continuesFromPreviousPage') }}
              </span>
              <template v-if="displayMode === 'semantic'">
                <p class="pdf-block__original pdf-block__original--semantic" v-html="readingBlockHtml(block, readingBlockSource(block))" />
                <p v-if="block.translation" class="pdf-block__translation pdf-block__translation--semantic" v-html="readingBlockHtml(block, block.translation)" />
                <div v-else-if="block.translatable && translationStatus.running" class="pdf-block__pending" />
              </template>
              <template v-else-if="displayMode === 'translation'">
                <p v-if="block.translation" class="pdf-block__translation pdf-block__translation--semantic pdf-block__translation--only" v-html="readingBlockHtml(block, block.translation)" />
                <p v-else-if="shouldShowTranslationOnlySource(block, translationStatus.running)" class="pdf-block__original pdf-block__original--semantic" v-html="readingBlockHtml(block, readingBlockSource(block))" />
                <div v-else-if="translationStatus.running" class="pdf-block__pending" />
              </template>
              <template v-else>
                <p class="pdf-block__original" v-html="readingBlockHtml(block, readingBlockSource(block))" />
                <p v-if="block.translation" class="pdf-block__translation" v-html="readingBlockHtml(block, block.translation)" />
                <div v-else-if="translationStatus.running" class="pdf-block__pending" />
              </template>
            </section>
          </template>
          <p v-if="!readingBlocks.length" class="pdf-no-text">{{ t('pdf.noText') }}</p>
          <div v-else class="pdf-page-continuation">
            <button class="chapter-continuation__button" :disabled="loadingPage" @click="continuePdfReading">
              <span>{{ pageNumber < pageCount ? t('pdf.pageContext', { page: pageNumber + 1 }) : t('pdf.documentFinished') }}</span>
              <strong>{{ pageNumber < pageCount ? t('pdf.continueNextPage') : t('ebook.backToLibrary') }}</strong>
              <b aria-hidden="true">→</b>
            </button>
          </div>
        </div>
      </article>
    </section>

    <Teleport to="body">
      <div
        v-if="enlargedVisualBlock?.imageUrl"
        class="pdf-visual-lightbox"
        role="dialog"
        aria-modal="true"
        :aria-label="visualBlockLabel(enlargedVisualBlock)"
        @click.self="closeVisualLightbox"
      >
        <button class="pdf-visual-lightbox__close" :aria-label="t('pdf.close')" @click="closeVisualLightbox">×</button>
        <img
          :src="enlargedVisualBlock.imageUrl"
          :alt="visualBlockLabel(enlargedVisualBlock)"
          @dblclick.stop.prevent="closeVisualLightbox"
        />
      </div>
    </Teleport>

    <footer v-if="pageCount" class="reader-progress pdf-reader-progress">
      <span>{{ t('pdf.pageProgress', { page: pageNumber, total: pageCount }) }}</span>
      <div class="reader-progress__track"><span :style="{ width: `${readingProgressPercent}%` }" /></div>
      <span>{{ readingProgressPercent }}%</span>
    </footer>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { useConfig } from '@/composables/useConfig'
import { useTheme } from '@/composables/useTheme'
import TranslationFailureNotice from '@/components/TranslationFailureNotice.vue'
import { isServiceConfigured } from '@/entrypoints/utils/option'
import { resolveLocale } from '@/entrypoints/utils/i18n'
import { EbookRepository } from '@/entrypoints/ebook/repository'
import { getEbookPageUrl } from '@/entrypoints/ebook/url'
import { downloadOriginalBook } from '@/entrypoints/ebook/export'
import { loadReaderSettings, saveReaderSettings } from '@/entrypoints/ebook/settings'
import type { EbookDisplayMode, EbookReaderSettings, EbookRecord } from '@/entrypoints/ebook/types'
import { DEFAULT_READER_SETTINGS, getEbookFormat } from '@/entrypoints/ebook/types'
import { resolveReaderKeyboardAction } from '@/entrypoints/utils/readerKeyboard'
import {
  DEFAULT_PDF_READING_LAYOUT,
  loadPdfReadingLayout,
  PDF_READING_LAYOUT_LIMITS as layoutLimits,
  savePdfReadingLayout,
} from './settings'
import { addCrossPageContext, type PdfContinuousBlock } from './pageContinuity'
import {
  selectPdfReadingBlocks,
  selectPdfReadingTranslationBlocks,
  selectPdfTranslationBlocksWithOptions,
} from './overlay'
import { downloadRemotePdf, PdfReaderController, PdfSourceError, type PdfRenderedPage } from './readerController'
import { addPdfToLibrary } from './library'
import { PdfTranslationCoordinator, type PdfTranslationStatus } from './translationCoordinator'
import { getRequestedPdfBookId, getRequestedPdfSource } from './url'
import {
  shouldShowTranslationOnlySource,
  shouldTranslatePdfMode,
  type PdfDisplayMode,
  usesPdfSemanticLayout,
} from './display'
import { PDF_LAYOUT_MODEL, pdfLayoutModelStore } from './layoutModelStore'
import { normalizedPdfPageAnchor, resolvePdfWheelZoom } from './zoom'
import PdfOutline from './PdfOutline.vue'
import { findPdfOutlineBlock, type PdfOutlineItem, type PdfOutlineTarget } from './outline'

interface PdfBlockView extends PdfContinuousBlock {
  translation?: string
}

const { t, locale } = useI18n()
const { config, loadConfig } = useConfig()
useTheme(config)
const controller = new PdfReaderController()
const repository = new EbookRepository()
const canvas = ref<HTMLCanvasElement>()
const originalPanel = ref<HTMLElement>()
const translationPanel = ref<HTMLElement>()
const overlayLayer = ref<HTMLElement>()
const thumbnailPanel = ref<HTMLElement>()
const navigationPanel = ref<HTMLElement>()
const fileInput = ref<HTMLInputElement>()
const layoutModelControl = ref<HTMLDetailsElement>()
const sourceUrl = ref(getRequestedPdfSource(location.search))
const requestedBookId = getRequestedPdfBookId(location.search)
const sourceLabel = ref(sourceUrl.value ?? '')
const storedTitle = ref('')
const currentFile = ref<File>()
const libraryBook = ref<EbookRecord>()
const addingToLibrary = ref(false)
const removingFromLibrary = ref(false)
const exportingOriginal = ref(false)
const libraryNotice = ref('')
let libraryNoticeTimer: number | undefined
const documentTitle = computed(() => {
  if (storedTitle.value) return storedTitle.value
  if (!sourceLabel.value) return t('pdf.title')
  try {
    const url = new URL(sourceLabel.value)
    return decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1) || url.hostname)
  }
  catch {
    return sourceLabel.value
  }
})
const displayMode = ref<PdfDisplayMode>('semantic')
const previewOpen = ref(false)
const readerSettings = reactive<Pick<EbookReaderSettings, 'fontScale' | 'lineHeight'>>({
  fontScale: 100,
  lineHeight: 1.7,
})
const readingLayout = reactive({ ...DEFAULT_PDF_READING_LAYOUT })
const loadingDocument = ref(false)
const loadingPage = ref(false)
const errorMessage = ref('')
const pageNumber = ref(1)
const pageCount = ref(0)
const navigationTab = ref<'outline' | 'pages'>('pages')
// 窄屏下侧栏是默认关闭的浮层，宽屏下是默认展开的固定栏；两者都只在本次阅读中有效。
const narrowScreen = window.matchMedia('(max-width: 860px)')
const isNarrowScreen = ref(narrowScreen.matches)
const navigationOpen = ref(false)
const navigationCollapsed = ref(false)
const sidebarHidden = computed(() => !isNarrowScreen.value && navigationCollapsed.value)
const navigationVisible = computed(() => isNarrowScreen.value ? navigationOpen.value : !navigationCollapsed.value)
const outlineItems = ref<PdfOutlineItem[]>([])
const loadingOutline = ref(false)
const outlineError = ref('')
const outlineNavigationError = ref('')
const activeOutlineId = ref('')
let outlineDocumentGeneration = 0
let outlineNavigationGeneration = 0
let navigationTabChosen = false
let currentOutlineTarget: PdfOutlineTarget | undefined
let currentPageRender: Promise<boolean> = Promise.resolve(true)
const thumbnailUrls = reactive(new Map<number, string>())
const originalPaneWidth = ref<number>()
const originalZoom = ref(1)
const renderedWidth = ref(0)
const renderedHeight = ref(0)
const blockCoordinateWidth = ref(0)
const blockCoordinateHeight = ref(0)
const blocks = ref<PdfBlockView[]>([])
const highlightedBlockId = ref('')
const enlargedVisualBlock = ref<PdfBlockView>()
const translationNotice = ref('')
const layoutStatus = reactive<{ mode: 'heuristic' | 'semantic'; elapsedMs: number; error: string }>({
  mode: 'heuristic',
  elapsedMs: 0,
  error: '',
})
const layoutModelState = reactive({ installed: false, busy: false, progress: 0, error: '' })
let layoutModelDownloadAbort: AbortController | undefined
let layoutModelPanelCloseTimer: number | undefined
const usesSemanticLayout = computed(() => usesPdfSemanticLayout(displayMode.value))
const usesInstalledSemanticLayout = computed(() => usesSemanticLayout.value && layoutModelState.installed)
const layoutModelNotice = computed(() => {
  if (layoutModelState.error) return t('pdf.semanticModelDownloadFailed', { error: layoutModelState.error })
  if (layoutModelState.busy) return t('pdf.semanticModelDownloading', { percent: layoutModelState.progress })
  if (layoutModelState.installed) return t('pdf.semanticModelInstalledHint')
  return t('pdf.semanticModelOptional', { size: Math.ceil(PDF_LAYOUT_MODEL.size / 1024 / 1024) })
})
const layoutModelActionLabel = computed(() => layoutModelState.busy
  ? layoutModelState.installed
    ? t('pdf.semanticModelRemove')
    : t('pdf.semanticModelDownloading', { percent: layoutModelState.progress })
  : layoutModelState.installed
    ? t('pdf.semanticModelRemove')
    : t('pdf.semanticModelDownload', { size: Math.ceil(PDF_LAYOUT_MODEL.size / 1024 / 1024) }))
const layoutModelStatusKind = computed(() => layoutModelState.busy
  ? 'busy'
  : layoutModelState.error
    ? 'error'
    : layoutModelState.installed
      ? 'installed'
      : 'missing')
const layoutModelStatusLabel = computed(() => layoutModelState.busy
  ? t('pdf.semanticModelDownloading', { percent: layoutModelState.progress })
  : layoutModelState.error
    ? t('pdf.semanticModelStatusError')
    : layoutModelState.installed
      ? t('pdf.semanticModelStatusInstalled')
      : t('pdf.semanticModelStatusMissing'))
const layoutModelStatusDetail = computed(() => layoutModelState.busy
  ? t('pdf.semanticModelStatusBusyDetail')
  : layoutModelState.error
    ? t('pdf.semanticModelStatusErrorDetail')
    : layoutModelState.installed
      ? t('pdf.semanticModelStatusInstalledDetail')
      : t('pdf.semanticModelStatusMissingDetail', { size: Math.ceil(PDF_LAYOUT_MODEL.size / 1024 / 1024) }))
const themeLabel = computed(() => t(`ebook.theme${config.value.theme === 'dark' ? 'Dark' : config.value.theme === 'light' ? 'Light' : 'Auto'}`))
const readerStyle = computed(() => ({
  '--reader-font-scale': String(readerSettings.fontScale / 100),
  '--reader-line-height': String(readerSettings.lineHeight),
  '--pdf-original-panel-width': originalPaneWidth.value ? `${originalPaneWidth.value}px` : '40%',
  '--pdf-navigation-width': sidebarHidden.value ? '0px' : '280px',
  '--pdf-paragraph-gap': `${readingLayout.paragraphGap}px`,
  '--pdf-reading-width': `${readingLayout.pageWidth}px`,
}))
const readingProgressPercent = computed(() => pageCount.value
  ? Math.round(pageNumber.value / pageCount.value * 100)
  : 0)
const thumbnailPages = computed(() => {
  return Array.from({ length: pageCount.value }, (_, index) => index + 1)
})
const overlayTranslationBlocks = computed(() => selectPdfTranslationBlocksWithOptions(blocks.value, {
  semanticLayout: layoutStatus.mode === 'semantic',
}) as PdfBlockView[])
const readingBlocks = computed(() => {
  if (!usesSemanticLayout.value) return overlayTranslationBlocks.value
  if (layoutStatus.mode !== 'semantic') return overlayTranslationBlocks.value
  return selectPdfReadingBlocks(blocks.value) as PdfBlockView[]
})
const translationBlocks = computed(() => selectTranslationBlocks(blocks.value, layoutStatus.mode) as PdfBlockView[])
const translatedOverlayBlocks = computed(() => overlayTranslationBlocks.value.filter(block => block.translation))
const translationStatus = reactive<PdfTranslationStatus>({ total: 0, completed: 0, failed: 0, running: false })
let renderGeneration = 0
let thumbnailGeneration = 0
let thumbnailObserver: IntersectionObserver | undefined
const thumbnailElements = new Map<number, HTMLElement>()
const loadingThumbnails = new Set<number>()
let stopPaneResize: (() => void) | undefined
let originalZoomRenderTimer: number | undefined
let originalZoomRenderGeneration = 0
interface PdfZoomAnchor {
  clientX: number
  clientY: number
  pageX: number
  pageY: number
}
let pendingOriginalZoomAnchor: PdfZoomAnchor | undefined
const coordinator = new PdfTranslationCoordinator({
  onTranslation: (blockId, translation) => {
    const block = blocks.value.find(item => item.id === blockId)
    if (block) block.translation = translation
    void nextTick(fitOverlayText)
  },
  onStatus: status => Object.assign(translationStatus, status),
  getVariant: () => {
    const { service, model, customModel, style, system_role, user_role, customProviders } = config.value
    return JSON.stringify([
      service, model?.[service], customModel?.[service], style, system_role?.[service], user_role?.[service],
      customProviders?.find(provider => provider.id === service),
    ])
  },
})
let prefetchRun = 0

function clearLibraryNotice(): void {
  if (libraryNoticeTimer !== undefined) window.clearTimeout(libraryNoticeTimer)
  libraryNoticeTimer = undefined
  libraryNotice.value = ''
}

function showLibraryNotice(message: string, duration = 3200): void {
  clearLibraryNotice()
  libraryNotice.value = message
  libraryNoticeTimer = window.setTimeout(clearLibraryNotice, duration)
}

function resetThumbnails(): void {
  thumbnailGeneration += 1
  thumbnailObserver?.disconnect()
  thumbnailObserver = undefined
  thumbnailElements.clear()
  loadingThumbnails.clear()
  thumbnailUrls.clear()
  resetOutline()
}

function resetOutline(): void {
  renderGeneration += 1
  coordinator.reset()
  outlineDocumentGeneration += 1
  outlineNavigationGeneration += 1
  outlineItems.value = []
  activeOutlineId.value = ''
  currentOutlineTarget = undefined
  loadingOutline.value = false
  outlineError.value = ''
  outlineNavigationError.value = ''
  navigationTab.value = 'pages'
  navigationTabChosen = false
  navigationOpen.value = false
  navigationCollapsed.value = false
}

function updateNarrowScreen(): void {
  isNarrowScreen.value = narrowScreen.matches
}

async function toggleNavigation(): Promise<void> {
  if (isNarrowScreen.value) {
    navigationOpen.value = !navigationOpen.value
    return
  }
  navigationCollapsed.value = !navigationCollapsed.value
  await nextTick()
  // 仅原文模式的原页按可用宽度绘制，侧栏变化后需要重绘。
  if (displayMode.value === 'original' && !loadingPage.value) await renderCurrentPage()
}

function selectNavigationTab(tab: 'outline' | 'pages'): void {
  navigationTabChosen = true
  navigationTab.value = tab
}

async function loadOutline(): Promise<void> {
  const generation = outlineDocumentGeneration
  loadingOutline.value = true
  try {
    const items = await controller.getOutline()
    if (generation !== outlineDocumentGeneration) return
    outlineItems.value = items
    // Do not replace a navigation choice made while the outline was loading.
    if (items.length && !navigationTabChosen) navigationTab.value = 'outline'
  }
  catch {
    if (generation === outlineDocumentGeneration) outlineError.value = t('pdf.outlineLoadFailed')
  }
  finally {
    if (generation === outlineDocumentGeneration) loadingOutline.value = false
  }
}

function cancelOriginalZoomRender(): void {
  originalZoomRenderGeneration += 1
  if (originalZoomRenderTimer !== undefined) window.clearTimeout(originalZoomRenderTimer)
  originalZoomRenderTimer = undefined
  pendingOriginalZoomAnchor = undefined
}

function resetOriginalZoom(): void {
  cancelOriginalZoomRender()
  originalZoom.value = 1
}

async function loadThumbnail(thumbnailPage: number): Promise<void> {
  if (thumbnailUrls.has(thumbnailPage) || loadingThumbnails.has(thumbnailPage)) return
  const generation = thumbnailGeneration
  loadingThumbnails.add(thumbnailPage)
  try {
    const imageUrl = await controller.renderThumbnail(thumbnailPage)
    if (generation === thumbnailGeneration) thumbnailUrls.set(thumbnailPage, imageUrl)
  }
  catch {
    // Keep the placeholder available when a thumbnail cannot be rendered.
  }
  finally {
    loadingThumbnails.delete(thumbnailPage)
  }
}

function registerThumbnailElement(thumbnailPage: number, target: unknown): void {
  const previous = thumbnailElements.get(thumbnailPage)
  if (previous && previous !== target) thumbnailObserver?.unobserve(previous)
  if (!(target instanceof HTMLElement)) {
    thumbnailElements.delete(thumbnailPage)
    return
  }
  thumbnailElements.set(thumbnailPage, target)
  thumbnailObserver?.observe(target)
}

function setupThumbnailObserver(): void {
  if (!thumbnailPanel.value || thumbnailObserver) return
  thumbnailObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      const thumbnailPage = Number((entry.target as HTMLElement).dataset.thumbnailPage)
      if (thumbnailPage) void loadThumbnail(thumbnailPage)
    }
  }, { root: thumbnailPanel.value, rootMargin: '180px 0px' })
  for (const element of thumbnailElements.values()) thumbnailObserver.observe(element)
}

function refreshThumbnailNavigation(): void {
  void nextTick().then(() => {
    setupThumbnailObserver()
    for (let thumbnailPage = Math.max(1, pageNumber.value - 2); thumbnailPage <= Math.min(pageCount.value, pageNumber.value + 2); thumbnailPage += 1) {
      void loadThumbnail(thumbnailPage)
    }
    thumbnailElements.get(pageNumber.value)?.scrollIntoView({ block: 'nearest' })
  })
}

async function openRemote(source: string): Promise<void> {
  resetThumbnails()
  resetOriginalZoom()
  loadingDocument.value = true
  errorMessage.value = ''
  sourceLabel.value = source
  currentFile.value = undefined
  storedTitle.value = ''
  try {
    libraryBook.value = await repository.findBookBySourceUrl(source)
    if (libraryBook.value) {
      await openStoredBook(libraryBook.value)
      return
    }
    pageCount.value = await controller.openRemote(source)
    pageNumber.value = 1
    void loadOutline()
    loadingDocument.value = false
    await nextTick()
    await renderCurrentPage()
  }
  catch (error) {
    pageCount.value = 0
    errorMessage.value = formatSourceError(error)
  }
  finally {
    loadingDocument.value = false
  }
}

async function openLocalFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  resetThumbnails()
  resetOriginalZoom()
  loadingDocument.value = true
  errorMessage.value = ''
  sourceUrl.value = undefined
  sourceLabel.value = file.name
  storedTitle.value = ''
  currentFile.value = file
  libraryBook.value = undefined
  clearLibraryNotice()
  try {
    pageCount.value = await controller.openFile(file)
    pageNumber.value = 1
    void loadOutline()
    loadingDocument.value = false
    await nextTick()
    await renderCurrentPage()
  }
  catch (error) {
    pageCount.value = 0
    errorMessage.value = formatSourceError(error)
  }
  finally {
    loadingDocument.value = false
  }
}

async function openStoredBook(book: EbookRecord): Promise<void> {
  if (getEbookFormat(book) !== 'pdf') {
    errorMessage.value = t('pdf.notPdf')
    return
  }
  resetThumbnails()
  resetOriginalZoom()
  loadingDocument.value = true
  errorMessage.value = ''
  clearLibraryNotice()
  libraryBook.value = book
  storedTitle.value = book.title
  sourceLabel.value = book.sourceUrl || book.filename
  sourceUrl.value = book.sourceUrl
  currentFile.value = new File([book.fileBlob], book.filename, { type: book.fileBlob.type || 'application/pdf' })
  try {
    pageCount.value = await controller.openFile(currentFile.value)
    void loadOutline()
    const progress = await repository.getProgress(book.bookId)
    pageNumber.value = Math.min(pageCount.value, Math.max(1, progress?.pageNumber ?? 1))
    await repository.markOpened(book.bookId)
    loadingDocument.value = false
    await nextTick()
    await renderCurrentPage()
  }
  catch (error) {
    pageCount.value = 0
    errorMessage.value = formatSourceError(error)
  }
  finally {
    loadingDocument.value = false
  }
}

async function addToLibrary(): Promise<void> {
  if (!pageCount.value || addingToLibrary.value) return
  addingToLibrary.value = true
  clearLibraryNotice()
  try {
    const result = await addPdfToLibrary({
      repository,
      file: currentFile.value,
      sourceUrl: sourceUrl.value,
    })
    libraryBook.value = result.book
    currentFile.value = result.file
    storedTitle.value = result.book.title
    await savePdfProgress()
    showLibraryNotice(t(result.duplicate ? 'pdf.alreadyInLibrary' : 'pdf.addedToLibrary'))
  }
  catch (error) {
    const message = error instanceof Error && error.message !== t('pdf.addToLibraryFailed')
      ? `${t('pdf.addToLibraryFailed')} ${error.message}`
      : t('pdf.addToLibraryFailed')
    showLibraryNotice(message, 6000)
  }
  finally {
    addingToLibrary.value = false
  }
}

async function removeFromLibrary(): Promise<void> {
  const book = libraryBook.value
  if (!book || removingFromLibrary.value) return
  if (!window.confirm(t('pdf.removeFromLibraryConfirm', { title: book.title }))) return
  removingFromLibrary.value = true
  clearLibraryNotice()
  try {
    await repository.removeBook(book.bookId)
    libraryBook.value = undefined
    showLibraryNotice(t('pdf.removedFromLibrary'))
  }
  catch {
    showLibraryNotice(t('pdf.removeFromLibraryFailed'), 6000)
  }
  finally {
    removingFromLibrary.value = false
  }
}

async function exportOriginalPdf(): Promise<void> {
  if (exportingOriginal.value) return
  exportingOriginal.value = true
  clearLibraryNotice()
  try {
    const file = currentFile.value ?? (sourceUrl.value ? await downloadRemotePdf(sourceUrl.value) : undefined)
    if (!file) throw new Error(t('ebook.exportFailed'))
    currentFile.value = file
    downloadOriginalBook({
      filename: libraryBook.value?.filename || file.name,
      title: libraryBook.value?.title || documentTitle.value,
      fileBlob: libraryBook.value?.fileBlob || file,
    })
  }
  catch {
    showLibraryNotice(t('ebook.exportFailed'), 6000)
  }
  finally {
    exportingOriginal.value = false
  }
}

function openLibrary(): void {
  window.location.href = getEbookPageUrl()
}

async function savePdfProgress(): Promise<void> {
  if (!libraryBook.value || !pageCount.value) return
  await repository.saveProgress({
    bookId: libraryBook.value.bookId,
    pageNumber: pageNumber.value,
    percentage: pageCount.value <= 1 ? 1 : (pageNumber.value - 1) / (pageCount.value - 1),
    updatedAt: Date.now(),
  })
}

function renderCurrentPage(): Promise<boolean> {
  currentPageRender = renderPageContent()
  return currentPageRender
}

function pageRenderWidth(): number {
  const fallbackPanelWidth = Math.min(720, Math.max(420, window.innerWidth * 0.42))
  const fitWidth = Math.max(240, (originalPanel.value?.clientWidth || fallbackPanelWidth) - 42)
  return fitWidth * originalZoom.value
}

async function loadContinuousBlocks(rendered: PdfRenderedPage): Promise<PdfContinuousBlock[]> {
  const [previousPage, nextPage] = await Promise.all([
    rendered.pageNumber > 1
      ? controller.extractPage(rendered.pageNumber - 1).catch(() => undefined)
      : undefined,
    rendered.pageNumber < rendered.pageCount
      ? controller.extractPage(rendered.pageNumber + 1).catch(() => undefined)
      : undefined,
  ])
  return addCrossPageContext(rendered.blocks, previousPage?.blocks, nextPage?.blocks)
}

function selectTranslationBlocks(
  pageBlocks: PdfContinuousBlock[],
  layoutMode: PdfRenderedPage['layoutMode'],
): PdfContinuousBlock[] {
  return usesSemanticLayout.value && layoutMode === 'semantic'
    ? selectPdfReadingTranslationBlocks(pageBlocks)
    : selectPdfTranslationBlocksWithOptions(pageBlocks, { semanticLayout: layoutMode === 'semantic' })
}

function pageTranslationContext(page: number): string {
  return `${documentTitle.value} · ${t('pdf.pageContext', { page })}`
}

async function renderPageContent(): Promise<boolean> {
  cancelOriginalZoomRender()
  const generation = ++renderGeneration
  await nextTick()
  if (generation !== renderGeneration || !canvas.value || !originalPanel.value) return false
  loadingPage.value = true
  translationNotice.value = ''
  if (shouldTranslatePdfMode(displayMode.value)) coordinator.leavePage(pageTranslationContext(pageNumber.value))
  else coordinator.cancel()
  blocks.value = []
  try {
    const rendered = await controller.renderPage(pageNumber.value, canvas.value, pageRenderWidth(), {
      semanticLayout: usesInstalledSemanticLayout.value,
    })
    if (generation !== renderGeneration) return false
    const continuousBlocks = await loadContinuousBlocks(rendered)
    if (generation !== renderGeneration) return false
    pageNumber.value = rendered.pageNumber
    pageCount.value = rendered.pageCount
    renderedWidth.value = rendered.width
    renderedHeight.value = rendered.height
    blockCoordinateWidth.value = rendered.width
    blockCoordinateHeight.value = rendered.height
    blocks.value = continuousBlocks.map(block => ({ ...block }))
    layoutStatus.mode = rendered.layoutMode
    layoutStatus.elapsedMs = rendered.layoutElapsedMs ?? 0
    layoutStatus.error = rendered.layoutError ?? ''
    if (displayMode.value === 'semantic' && layoutModelState.installed && rendered.layoutMode !== 'semantic') {
      translationNotice.value = t('pdf.semanticFallback', { error: rendered.layoutError || t('pdf.semanticUnknownError') })
    }
    refreshThumbnailNavigation()
    void savePdfProgress()
    if (shouldTranslatePdfMode(displayMode.value)) void startTranslation()
    return true
  }
  catch (error) {
    if (generation !== renderGeneration) return false
    errorMessage.value = formatSourceError(error)
    return false
  }
  finally {
    if (generation === renderGeneration) loadingPage.value = false
  }
}

async function renderOriginalZoomAtAnchor(): Promise<void> {
  originalZoomRenderTimer = undefined
  const panel = originalPanel.value
  const targetCanvas = canvas.value
  const anchor = pendingOriginalZoomAnchor
  pendingOriginalZoomAnchor = undefined
  if (!panel || !targetCanvas || !anchor || !pageCount.value) return

  const generation = ++originalZoomRenderGeneration
  const fitWidth = Math.max(240, panel.clientWidth - 42)
  try {
    const rendered = await controller.renderPageCanvas(
      pageNumber.value,
      targetCanvas,
      fitWidth * originalZoom.value,
    )
    if (generation !== originalZoomRenderGeneration) return
    renderedWidth.value = rendered.width
    renderedHeight.value = rendered.height
    await nextTick()
    const page = panel.querySelector<HTMLElement>('.pdf-page')
    if (!page) return
    const pageRect = page.getBoundingClientRect()
    const anchoredClientX = pageRect.left + anchor.pageX * pageRect.width
    const anchoredClientY = pageRect.top + anchor.pageY * pageRect.height
    panel.scrollLeft += anchoredClientX - anchor.clientX
    panel.scrollTop += anchoredClientY - anchor.clientY
  }
  catch {
    // A newer wheel event or a page render can cancel the in-flight canvas render.
  }
}

function handleOriginalWheel(event: WheelEvent): void {
  if ((!event.ctrlKey && !event.metaKey) || loadingPage.value || !pageCount.value) return
  const panel = originalPanel.value
  const page = panel?.querySelector<HTMLElement>('.pdf-page')
  if (!panel || !page) return
  event.preventDefault()

  const nextZoom = resolvePdfWheelZoom(originalZoom.value, event.deltaY, event.deltaMode)
  if (nextZoom === originalZoom.value) return
  const pageRect = page.getBoundingClientRect()
  pendingOriginalZoomAnchor = {
    clientX: event.clientX,
    clientY: event.clientY,
    pageX: normalizedPdfPageAnchor(event.clientX, pageRect.left, pageRect.width),
    pageY: normalizedPdfPageAnchor(event.clientY, pageRect.top, pageRect.height),
  }
  originalZoom.value = nextZoom
  originalZoomRenderGeneration += 1
  if (originalZoomRenderTimer !== undefined) window.clearTimeout(originalZoomRenderTimer)
  originalZoomRenderTimer = window.setTimeout(() => void renderOriginalZoomAtAnchor(), 90)
}

function canTranslate(): boolean {
  if (!config.value.on) {
    translationNotice.value = t('pdf.translationDisabled')
    return false
  }
  if (!isServiceConfigured(config.value.service, config.value)) {
    translationNotice.value = t('pdf.serviceNotConfigured')
    return false
  }
  return true
}

async function startTranslation(): Promise<void> {
  if (!canTranslate()) return
  const generation = renderGeneration
  await coordinator.start(translationBlocks.value, pageTranslationContext(pageNumber.value), sourceUrl.value)
  if (generation === renderGeneration) void prefetchFollowingPages()
}

async function retryFailed(): Promise<void> {
  if (!canTranslate()) return
  const generation = renderGeneration
  await coordinator.retryFailed()
  if (generation === renderGeneration) void prefetchFollowingPages()
}

/** 当前页译完后，由近到远逐页提前翻译；翻页、换文档、关闭翻译或整页失败时停止。 */
async function prefetchFollowingPages(): Promise<void> {
  // 当前页一段都没译成时，多半是服务或额度问题，不再继续发送请求。
  if (translationStatus.running || (translationStatus.total > 0 && !translationStatus.completed)) return
  // 已因限流停下，等用户决定是否继续。
  if (translationStatus.failureReason === 'rateLimit') return
  const run = ++prefetchRun
  const generation = renderGeneration
  const currentPage = pageNumber.value
  const isActive = () => run === prefetchRun
    && generation === renderGeneration
    && shouldTranslatePdfMode(displayMode.value)
    && Boolean(config.value.on)
    && isServiceConfigured(config.value.service, config.value)
  try {
    for (let offset = 1; isActive() && offset <= readingLayout.prefetchPages; offset += 1) {
      const page = currentPage + offset
      if (page > pageCount.value) return
      const prepared = await controller.preparePage(page, pageRenderWidth(), {
        semanticLayout: usesInstalledSemanticLayout.value,
      })
      const pageBlocks = await loadContinuousBlocks(prepared)
      if (!isActive() || offset > readingLayout.prefetchPages) return
      const succeeded = await coordinator.prefetch(
        selectTranslationBlocks(pageBlocks, prepared.layoutMode),
        pageTranslationContext(page),
        sourceUrl.value,
      )
      if (!succeeded) return
    }
  }
  catch {
    // 提前翻译失败不打扰阅读，翻到该页时会按正常流程重新解析和翻译。
  }
}

function overlayFontSize(block: PdfBlockView): number {
  const base = block.fontHeight ?? (block.kind === 'heading' ? 15 : 10)
  return Math.max(block.kind === 'caption' ? 7.5 : 8, base * (block.kind === 'heading' ? 1.02 : 0.96))
}

function overlayBlockStyle(block: PdfBlockView): Record<string, string> {
  if (!blockCoordinateWidth.value || !blockCoordinateHeight.value) return {}
  const horizontalPadding = 2
  const verticalPadding = Math.max(2, Math.min(6, (block.fontHeight ?? 10) * 0.24))
  return {
    left: `calc(${block.x / blockCoordinateWidth.value * 100}% - ${horizontalPadding}px)`,
    top: `calc(${block.y / blockCoordinateHeight.value * 100}% - ${verticalPadding}px)`,
    width: `calc(${block.width / blockCoordinateWidth.value * 100}% + ${horizontalPadding * 2}px)`,
    height: `calc(${block.height / blockCoordinateHeight.value * 100}% + ${verticalPadding * 2}px)`,
    '--pdf-overlay-font-size': `${overlayFontSize(block)}px`,
  }
}

function fitOverlayText(): void {
  requestAnimationFrame(() => {
    overlayLayer.value?.querySelectorAll<HTMLElement>('.pdf-translation-overlay__text').forEach(text => {
      const container = text.parentElement
      if (!container) return
      const baseSize = Number(text.dataset.baseSize) || 10
      const minimumSize = Math.max(6.5, baseSize * 0.68)
      let fontSize = baseSize
      text.style.fontSize = `${fontSize}px`
      while (
        fontSize > minimumSize
        && (text.scrollHeight > container.clientHeight + 1 || text.scrollWidth > container.clientWidth + 1)
      ) {
        fontSize -= 0.5
        text.style.fontSize = `${fontSize}px`
      }
      text.classList.toggle(
        'pdf-translation-overlay__text--clipped',
        text.scrollHeight > container.clientHeight + 1 || text.scrollWidth > container.clientWidth + 1,
      )
    })
  })
}

function goToPage(value: number): void {
  const nextPage = Math.min(pageCount.value, Math.max(1, Math.trunc(value || 1)))
  if (nextPage === pageNumber.value || loadingPage.value) return
  outlineNavigationGeneration += 1
  activeOutlineId.value = ''
  currentOutlineTarget = undefined
  outlineNavigationError.value = ''
  pageNumber.value = nextPage
  const generation = outlineNavigationGeneration
  void renderCurrentPage().then(rendered => {
    if (rendered && generation === outlineNavigationGeneration) resetReaderScroll()
  })
}

async function navigateToOutline(item: PdfOutlineItem): Promise<void> {
  const generation = ++outlineNavigationGeneration
  outlineNavigationError.value = ''
  try {
    const target = await controller.resolveOutlineTarget(item)
    if (generation !== outlineNavigationGeneration) return
    if (!target) {
      outlineNavigationError.value = t('pdf.outlineTargetMissing')
      return
    }
    // Wait for the shared canvas to finish before rendering another page.
    // Newer selections supersede both destination lookups and in-flight renders.
    await currentPageRender
    if (generation !== outlineNavigationGeneration) return
    if (target.pageNumber !== pageNumber.value || !blocks.value.length) {
      pageNumber.value = target.pageNumber
      const rendered = await renderCurrentPage()
      if (generation !== outlineNavigationGeneration) return
      if (!rendered) throw new Error('PDF outline page could not be rendered')
    }
    activeOutlineId.value = item.id
    currentOutlineTarget = target
    await nextTick()
    if (generation !== outlineNavigationGeneration) return
    scrollToOutlineTarget(target)
    navigationOpen.value = false
  }
  catch {
    if (generation === outlineNavigationGeneration) outlineNavigationError.value = t('pdf.outlineTargetMissing')
  }
}

function scrollToOutlineTarget(target: PdfOutlineTarget): void {
  resetReaderScroll()
  const panel = originalPanel.value
  const page = panel?.querySelector<HTMLElement>('.pdf-page')
  if (panel && page) {
    const panelRect = panel.getBoundingClientRect()
    const pageRect = page.getBoundingClientRect()
    panel.scrollTop += pageRect.top - panelRect.top + target.y * renderedHeight.value
    panel.scrollLeft += pageRect.left - panelRect.left + target.x * renderedWidth.value
  }
  const block = findPdfOutlineBlock(readingBlocks.value, target, blockCoordinateWidth.value, blockCoordinateHeight.value)
  highlightedBlockId.value = block?.id ?? ''
  if (block) {
    translationPanel.value
      ?.querySelector<HTMLElement>(`[data-reading-block-id="${CSS.escape(block.id)}"]`)
      ?.scrollIntoView({ block: 'start' })
  }
}

function toggleOriginalPreview(targetPage?: number): void {
  if (targetPage && targetPage !== pageNumber.value) goToPage(targetPage)
  previewOpen.value = !previewOpen.value
}

function paneWidthBounds(): { min: number; max: number } {
  const workspace = originalPanel.value?.closest<HTMLElement>('.pdf-workspace')
  const availableWidth = workspace?.clientWidth ?? window.innerWidth
  const sidebarWidth = navigationPanel.value?.offsetWidth ?? 280
  const min = 280
  return { min, max: Math.max(min, availableWidth - sidebarWidth - 368) }
}

function setOriginalPaneWidth(width: number): void {
  const { min, max } = paneWidthBounds()
  originalPaneWidth.value = Math.min(max, Math.max(min, Math.round(width)))
}

function resizeOriginalPaneBy(delta: number): void {
  setOriginalPaneWidth((originalPaneWidth.value ?? originalPanel.value?.clientWidth ?? 480) + delta)
  void renderCurrentPage()
}

function startPaneResize(event: PointerEvent): void {
  if (!originalPanel.value) return
  event.preventDefault()
  stopPaneResize?.()
  const startX = event.clientX
  const startWidth = originalPanel.value.clientWidth
  const handlePointerMove = (moveEvent: PointerEvent) => setOriginalPaneWidth(startWidth + moveEvent.clientX - startX)
  const handlePointerUp = () => {
    stopPaneResize?.()
    void renderCurrentPage()
  }
  stopPaneResize = () => {
    window.removeEventListener('pointermove', handlePointerMove)
    window.removeEventListener('pointerup', handlePointerUp)
    document.body.classList.remove('pdf-pane-resizing')
    stopPaneResize = undefined
  }
  document.body.classList.add('pdf-pane-resizing')
  window.addEventListener('pointermove', handlePointerMove)
  window.addEventListener('pointerup', handlePointerUp, { once: true })
}

function continuePdfReading(): void {
  if (pageNumber.value < pageCount.value) {
    goToPage(pageNumber.value + 1)
    return
  }
  openLibrary()
}

function resetReaderScroll(): void {
  if (originalPanel.value) originalPanel.value.scrollTop = 0
  if (translationPanel.value) translationPanel.value.scrollTop = 0
}

function scrollReaderByViewport(direction: -1 | 1): boolean {
  const panel = displayMode.value === 'original' || displayMode.value === 'overlay' || !translationPanel.value
    ? originalPanel.value
    : translationPanel.value
  if (!panel || panel.clientHeight <= 0) return false
  const distance = Math.max(1, Math.round(panel.clientHeight * 0.9))
  const maxScrollTop = Math.max(0, panel.scrollHeight - panel.clientHeight)
  panel.scrollTop = Math.min(maxScrollTop, Math.max(0, panel.scrollTop + direction * distance))
  return true
}

function handleReaderKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && enlargedVisualBlock.value) {
    event.preventDefault()
    closeVisualLightbox()
    return
  }
  if (enlargedVisualBlock.value) return
  if (!pageCount.value) return
  const action = resolveReaderKeyboardAction(event)
  if (!action) return
  if (action === 'previous') {
    if (pageNumber.value <= 1 || loadingPage.value) return
    event.preventDefault()
    goToPage(pageNumber.value - 1)
    return
  }
  if (action === 'next') {
    if (pageNumber.value >= pageCount.value || loadingPage.value) return
    event.preventDefault()
    goToPage(pageNumber.value + 1)
    return
  }
  if (scrollReaderByViewport(action === 'page-up' ? -1 : 1)) event.preventDefault()
}

function setDisplayMode(mode: PdfDisplayMode): void {
  if (displayMode.value === mode) return
  displayMode.value = mode
  void savePdfReaderSettings()
}

async function installLayoutModel(): Promise<void> {
  if (layoutModelState.busy || layoutModelState.installed) return
  layoutModelState.busy = true
  layoutModelState.progress = 0
  layoutModelState.error = ''
  layoutModelDownloadAbort = new AbortController()
  try {
    await pdfLayoutModelStore.download((progress) => {
      layoutModelState.progress = progress.percent
    }, layoutModelDownloadAbort.signal)
    layoutModelState.installed = true
    layoutModelState.progress = 100
    controller.resetLayoutModel()
    if (pageCount.value && usesSemanticLayout.value) await renderCurrentPage()
    if (layoutModelPanelCloseTimer !== undefined) window.clearTimeout(layoutModelPanelCloseTimer)
    layoutModelPanelCloseTimer = window.setTimeout(() => {
      layoutModelControl.value?.removeAttribute('open')
      layoutModelPanelCloseTimer = undefined
    }, 2200)
  }
  catch (error) {
    if (layoutModelDownloadAbort.signal.aborted) return
    layoutModelState.error = error instanceof Error ? error.message : String(error)
  }
  finally {
    layoutModelState.busy = false
    layoutModelDownloadAbort = undefined
  }
}

async function removeLayoutModel(): Promise<void> {
  if (layoutModelState.busy || !layoutModelState.installed) return
  layoutModelState.busy = true
  layoutModelState.error = ''
  try {
    await pdfLayoutModelStore.remove()
    layoutModelState.installed = false
    layoutModelState.progress = 0
    controller.resetLayoutModel()
    if (pageCount.value && usesSemanticLayout.value) await renderCurrentPage()
  }
  catch (error) {
    layoutModelState.error = error instanceof Error ? error.message : String(error)
  }
  finally {
    layoutModelState.busy = false
  }
}

function toggleLayoutModel(): void {
  void (layoutModelState.installed ? removeLayoutModel() : installLayoutModel())
}

function cycleTheme(): void {
  const themes = ['auto', 'light', 'dark'] as const
  const current = themes.indexOf(config.value.theme as typeof themes[number])
  config.value.theme = themes[(current + 1) % themes.length]
}

function resetReadingSettings(): void {
  readerSettings.fontScale = DEFAULT_READER_SETTINGS.fontScale
  readerSettings.lineHeight = DEFAULT_READER_SETTINGS.lineHeight
  Object.assign(readingLayout, DEFAULT_PDF_READING_LAYOUT)
  void savePdfReaderSettings()
  void savePdfReadingLayout(readingLayout)
}

async function savePdfReaderSettings(): Promise<void> {
  const sharedDisplayMode: EbookDisplayMode = displayMode.value === 'original'
    ? 'original'
    : displayMode.value === 'translation'
      ? 'translation'
      : 'bilingual'
  await saveReaderSettings({
    fontScale: readerSettings.fontScale,
    lineHeight: readerSettings.lineHeight,
    displayMode: sharedDisplayMode,
  })
}

function sourceRegionStyle(block: PdfBlockView): Record<string, string> {
  if (!blockCoordinateWidth.value || !blockCoordinateHeight.value) return {}
  return {
    left: `${block.x / blockCoordinateWidth.value * 100}%`,
    top: `${block.y / blockCoordinateHeight.value * 100}%`,
    width: `${block.width / blockCoordinateWidth.value * 100}%`,
    height: `${block.height / blockCoordinateHeight.value * 100}%`,
  }
}

function isSourceRegionActive(block: PdfBlockView): boolean {
  return highlightedBlockId.value === block.id
}

function readingBlockSource(block: PdfBlockView): string {
  return block.translationSource?.trim() || block.mathSource?.trim() || block.text
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

function renderInlineMath(latex: string, fallback: string): string {
  try {
    return katex.renderToString(latex, {
      displayMode: false,
      output: 'htmlAndMathml',
      strict: 'warn',
      throwOnError: true,
      trust: false,
    })
  }
  catch {
    return `<span class="pdf-inline-math-fallback">${escapeHtml(fallback)}</span>`
  }
}

function readingBlockHtml(block: PdfBlockView, text: string): string {
  const expressions = block.inlineMath ?? []
  if (!expressions.length) return escapeHtml(text)
  let cursor = 0
  let html = ''
  while (cursor < text.length) {
    const next = expressions
      .map(expression => ({ expression, index: text.indexOf(expression.token, cursor) }))
      .filter(match => match.index >= 0)
      .sort((left, right) => left.index - right.index)[0]
    if (!next) {
      html += escapeHtml(text.slice(cursor))
      break
    }
    html += escapeHtml(text.slice(cursor, next.index))
    html += renderInlineMath(next.expression.latex, next.expression.source)
    cursor = next.index + next.expression.token.length
  }
  return html
}

function focusBlock(block: PdfBlockView): void {
  highlightedBlockId.value = block.id
  originalPanel.value
    ?.querySelector<HTMLElement>(`.pdf-source-region[data-block-id="${CSS.escape(block.id)}"]`)
    ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

function visualBlockLabel(block: PdfBlockView): string {
  const key = block.visualKind === 'table'
    ? 'pdf.visualTable'
    : block.visualKind === 'chart'
      ? 'pdf.visualChart'
      : block.visualKind === 'formula'
        ? 'pdf.visualFormula'
        : block.visualKind === 'algorithm'
          ? 'pdf.visualAlgorithm'
          : 'pdf.visualImage'
  return t(key)
}

function visualBlockStyle(block: PdfBlockView): Record<string, string> {
  const formulaLike = block.visualKind === 'formula' || block.visualKind === 'algorithm'
  const preferredWidth = formulaLike
    ? Math.min(760, Math.max(260, block.width * 2.2))
    : Math.min(860, Math.max(420, block.width * 1.35))
  return { '--pdf-visual-display-width': `${Math.round(preferredWidth)}px` }
}

function openVisualLightbox(block: PdfBlockView): void {
  if (!block.imageUrl) return
  enlargedVisualBlock.value = block
}

function closeVisualLightbox(): void {
  enlargedVisualBlock.value = undefined
}

function chooseLocalFile(): void {
  fileInput.value?.click()
}

function formatSourceError(error: unknown): string {
  if (error instanceof PdfSourceError) {
    const keys = {
      LOAD_FAILED: 'pdf.loadFailed',
      NOT_PDF: 'pdf.notPdf',
      PASSWORD_REQUIRED: 'pdf.passwordRequired',
    } as const
    return t(keys[error.code])
  }
  return error instanceof Error ? error.message : t('pdf.loadFailed')
}

onMounted(async () => {
  narrowScreen.addEventListener('change', updateNarrowScreen)
  await loadConfig()
  locale.value = resolveLocale(config.value.uiLocale || 'auto')
  try {
    layoutModelState.installed = (await pdfLayoutModelStore.getStatus()).installed
  }
  catch (error) {
    layoutModelState.error = error instanceof Error ? error.message : String(error)
  }
  const sharedReaderSettings = await loadReaderSettings()
  readerSettings.fontScale = sharedReaderSettings.fontScale
  readerSettings.lineHeight = sharedReaderSettings.lineHeight
  Object.assign(readingLayout, await loadPdfReadingLayout())
  displayMode.value = sharedReaderSettings.displayMode === 'original'
    ? 'original'
    : sharedReaderSettings.displayMode === 'translation'
      ? 'translation'
      : 'semantic'
  if (requestedBookId) {
    const book = await repository.getBook(requestedBookId)
    if (book) await openStoredBook(book)
    else errorMessage.value = t('pdf.libraryBookMissing')
  }
  else if (sourceUrl.value) await openRemote(sourceUrl.value)
  window.addEventListener('keydown', handleReaderKeyDown)
  window.addEventListener('pagehide', savePdfProgressImmediately)
})

watch(() => readingLayout.prefetchPages, (pages, previousPages) => {
  if (pages < previousPages) coordinator.cancelPrefetch()
  if (pages && pageCount.value && !loadingPage.value && shouldTranslatePdfMode(displayMode.value)) void prefetchFollowingPages()
})

watch(displayMode, async (nextMode, previousMode) => {
  if (!shouldTranslatePdfMode(nextMode)) coordinator.cancelPrefetch()
  if (!pageCount.value || loadingPage.value) return
  const semanticBoundaryChanged = isSemanticMode(nextMode) !== isSemanticMode(previousMode)
  const generation = outlineNavigationGeneration
  if (semanticBoundaryChanged && !await renderCurrentPage()) return
  await nextTick()
  if (generation === outlineNavigationGeneration && currentOutlineTarget?.pageNumber === pageNumber.value) scrollToOutlineTarget(currentOutlineTarget)
})

watch(navigationTab, tab => {
  if (tab === 'pages') refreshThumbnailNavigation()
})

watch(previewOpen, open => {
  if (open && pageCount.value && usesSemanticLayout.value && !loadingPage.value) void renderCurrentPage()
})

function isSemanticMode(mode: PdfDisplayMode): boolean {
  return usesPdfSemanticLayout(mode)
}

function savePdfProgressImmediately(): void {
  void savePdfProgress()
}

onBeforeUnmount(() => {
  resetOutline()
  renderGeneration += 1
  cancelOriginalZoomRender()
  clearLibraryNotice()
  stopPaneResize?.()
  thumbnailObserver?.disconnect()
  layoutModelDownloadAbort?.abort()
  if (layoutModelPanelCloseTimer !== undefined) window.clearTimeout(layoutModelPanelCloseTimer)
  coordinator.cancel()
  controller.close()
  pdfLayoutModelStore.close()
  repository.close()
  narrowScreen.removeEventListener('change', updateNarrowScreen)
  window.removeEventListener('keydown', handleReaderKeyDown)
  window.removeEventListener('pagehide', savePdfProgressImmediately)
})
</script>
