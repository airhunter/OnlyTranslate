<template>
  <main
    v-if="!activeBook"
    class="library-shell"
    @dragenter.prevent="handleDragEnter"
    @dragover.prevent="handleDragOver"
    @dragleave.prevent="handleDragLeave"
    @drop.prevent="handleDrop"
  >
    <div v-if="draggingFile" class="library-drop-overlay" role="status">
      <div class="empty-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M4 4.5h5a3 3 0 0 1 3 3V20a3 3 0 0 0-3-3H4z" />
          <path d="M20 4.5h-5a3 3 0 0 0-3 3V20a3 3 0 0 1 3-3h5z" />
        </svg>
      </div>
      <strong>{{ t('ebook.dropActive') }}</strong>
    </div>
    <header class="library-header">
      <div class="library-header-copy">
        <p class="eyebrow">OnlyTranslate</p>
        <h1>{{ t('ebook.libraryTitle') }}</h1>
        <p class="subtitle">{{ t('ebook.librarySubtitle') }}</p>
      </div>
      <div class="library-header-actions">
        <button class="secondary-button" :disabled="libraryBusy" @click="chooseBackupFile">
          {{ restoring ? t('common.processing') : t('ebook.restoreLibrary') }}
        </button>
        <button class="secondary-button" :disabled="libraryBusy || !books.length" @click="backupLibrary">
          {{ backingUp ? t('common.processing') : t('ebook.backupLibrary') }}
        </button>
        <button class="primary-button" :disabled="libraryBusy" @click="chooseFile">
          {{ importing ? t('common.processing') : t('ebook.importBook') }}
        </button>
      </div>
      <input ref="fileInput" class="visually-hidden" type="file" accept=".epub,.pdf,application/epub+zip,application/pdf" @change="importFile" />
      <input ref="backupFileInput" class="visually-hidden" type="file" :accept="EBOOK_BACKUP_EXTENSION" @change="restoreLibrary" />
    </header>

    <section v-if="errorMessage" class="notice notice--error" role="alert">{{ errorMessage }}</section>
    <section v-else-if="noticeMessage" class="notice notice--success" role="status">{{ noticeMessage }}</section>
    <section v-if="books.length" class="book-grid" :aria-label="t('ebook.recentBooks')">
      <article v-for="item in books" :key="item.record.bookId" class="book-card">
        <button
          class="book-remove-button"
          :aria-label="`${t('ebook.removeBook')}: ${item.record.title}`"
          @click="removeBook(item.record)"
        >
          {{ t('ebook.removeBook') }}
        </button>
        <button
          type="button"
          class="cover"
          :aria-label="`${t('ebook.continueReading')}: ${item.record.title}`"
          @click="openBook(item.record)"
        >
          <img v-if="coverUrls[item.record.bookId]" :src="coverUrls[item.record.bookId]" alt="" />
          <span v-else-if="getEbookFormat(item.record) === 'pdf'" class="cover-fallback cover-fallback--pdf">
            <small>PDF</small>
            <strong>{{ getPdfCoverTitle(item.record) }}</strong>
          </span>
          <span v-else>{{ item.record.title.slice(0, 1).toLocaleUpperCase() }}</span>
        </button>
        <div class="book-info">
          <h2 :title="item.record.title">{{ item.record.title }}</h2>
          <p><span class="book-format">{{ getEbookFormat(item.record).toLocaleUpperCase() }}</span>{{ item.record.author || t('ebook.unknownAuthor') }}</p>
          <div class="progress-track"><span :style="{ width: `${Math.round(item.progress * 100)}%` }" /></div>
          <div class="book-meta">
            <span>{{ t('ebook.readingProgress', { percent: Math.round(item.progress * 100) }) }}</span>
            <time>{{ formatTime(item.record.lastOpenedAt) }}</time>
          </div>
          <div class="card-actions">
            <button class="primary-button primary-button--small" @click="openBook(item.record)">{{ t('ebook.continueReading') }}</button>
            <button class="book-action-link" @click="exportBook(item.record)">{{ t('ebook.exportAction') }}</button>
          </div>
        </div>
      </article>
    </section>

    <section v-else-if="!loadingLibrary" class="empty-library">
      <div class="empty-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M4 4.5h5a3 3 0 0 1 3 3V20a3 3 0 0 0-3-3H4z" />
          <path d="M20 4.5h-5a3 3 0 0 0-3 3V20a3 3 0 0 1 3-3h5z" />
        </svg>
      </div>
      <h2>{{ t('ebook.emptyTitle') }}</h2>
      <p>{{ t('ebook.emptyDescription') }}</p>
      <button class="primary-button" :disabled="libraryBusy" @click="chooseFile">{{ t('ebook.importBook') }}</button>
      <span class="drop-hint">{{ t('ebook.dropHint') }}</span>
    </section>

    <footer class="storage-summary">
      <div>
        <strong>{{ t('ebook.bookStorageUsage', { usage: formatBytes(bookStorageUsage) }) }}</strong>
        <span> · {{ t('ebook.storageUsage', { usage: formatBytes(storageEstimate.usage), quota: formatBytes(storageEstimate.quota) }) }}</span>
        <span v-if="storageEstimate.persisted"> · {{ t('ebook.persistentStorage') }}</span>
      </div>
      <p>{{ t('ebook.uninstallWarning') }}</p>
    </footer>
  </main>

  <main v-else class="reader-shell">
    <header class="reader-toolbar">
      <button class="icon-button" :aria-label="t('ebook.backToLibrary')" @click="closeBook">←</button>
      <button
        type="button"
        class="icon-button reader-sidebar-toggle"
        :title="t(sidebarCollapsed ? 'pdf.showNavigation' : 'pdf.hideNavigation')"
        :aria-label="t(sidebarCollapsed ? 'pdf.showNavigation' : 'pdf.hideNavigation')"
        :aria-expanded="!sidebarCollapsed"
        aria-controls="ebook-sidebar"
        @click="toggleSidebar"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
          <path d="M9 4.5v15" />
        </svg>
      </button>
      <div class="reader-title">
        <strong>{{ activeBook.title }}</strong>
        <span>{{ activeBook.author || t('ebook.unknownAuthor') }}</span>
      </div>
      <nav class="chapter-toolbar-navigation" :aria-label="t('ebook.chapterNavigation')">
        <button
          class="chapter-toolbar-button"
          :title="`${t('ebook.continuePreviousChapter')} (←)`"
          :aria-label="`${t('ebook.continuePreviousChapter')} (←)`"
          aria-keyshortcuts="ArrowLeft"
          :disabled="!chapterContinuation.previousHref || chapterNavigationPending"
          @click="continueToPreviousChapter"
        >
          <span aria-hidden="true">‹</span>
          <span class="chapter-toolbar-button__label">{{ t('ebook.previousChapter') }}</span>
        </button>
        <button
          class="chapter-toolbar-button"
          :title="`${t('ebook.continueNextChapter')} (→)`"
          :aria-label="`${t('ebook.continueNextChapter')} (→)`"
          aria-keyshortcuts="ArrowRight"
          :disabled="!chapterContinuation.nextHref || chapterNavigationPending"
          @click="continueToNextChapter"
        >
          <span class="chapter-toolbar-button__label">{{ t('ebook.nextChapter') }}</span>
          <span aria-hidden="true">›</span>
        </button>
      </nav>
      <div class="translation-status" :class="{ 'translation-status--warning': translationNotice }">
        <span v-if="translationNotice">{{ translationNotice }}</span>
        <span v-else-if="translationStatus.running">{{ t('ebook.translating', translationStatus) }}</span>
        <span v-else>{{ t('ebook.translationComplete', translationStatus) }}</span>
        <button v-if="translationStatus.failed" class="text-button" @click="retryFailed">{{ t('ebook.retryFailed') }}</button>
        <button v-if="needsEnable" class="text-button" @click="enableTranslation">{{ t('ebook.enableTranslation') }}</button>
        <button v-if="needsSettings" class="text-button" @click="openSettings">{{ t('common.settings') }}</button>
      </div>
      <div class="toolbar-controls">
        <button class="control-button" :title="t('ebook.exportOriginal')" @click="exportBook(activeBook)">
          {{ t('ebook.exportOriginal') }}
        </button>
        <button
          class="control-button"
          :title="t('ebook.displayMode')"
          @click="cycleDisplayMode"
        >
          {{ t('ebook.displayMode') }} · {{ displayModeLabel }}
        </button>
        <button
          class="control-button retranslate-button"
          :title="t('ebook.retranslateChapter')"
          :disabled="translationStatus.running || translationStatus.total === 0"
          @click="retranslateCurrentChapter"
        >
          <span aria-hidden="true">↻</span>
          <span class="retranslate-button__label">{{ t('ebook.retranslateChapter') }}</span>
        </button>
        <button class="control-button" @click="cycleTheme">{{ t('ebook.theme') }} · {{ themeLabel }}</button>
        <details class="reader-settings">
          <summary class="control-button" :title="t('pdf.readingSettings')" :aria-label="t('pdf.readingSettings')">
            <b aria-hidden="true">Aa</b><span class="reader-settings__label">{{ t('pdf.readingSettings') }}</span>
          </summary>
          <div class="reader-settings__panel">
            <label>
              <span>{{ t('ebook.fontSize') }}</span>
              <input v-model.number="readerSettings.fontScale" type="range" min="70" max="180" step="5" @change="applyReaderSettings" />
              <output>{{ readerSettings.fontScale }}%</output>
            </label>
            <label>
              <span>{{ t('pdf.lineSpacing') }}</span>
              <input v-model.number="readerSettings.lineHeight" type="range" min="1.2" max="2.6" step="0.1" @change="applyReaderSettings" />
              <output>{{ readerSettings.lineHeight.toFixed(1) }}</output>
            </label>
            <label>
              <span>{{ t('pdf.paragraphSpacing') }}</span>
              <input v-model.number="paragraphGapInput" type="range" :min="BOOK_PARAGRAPH_GAP" :max="layoutLimits.paragraphGap.max" :step="layoutLimits.paragraphGap.step" :aria-valuetext="paragraphGapLabel" @change="applyReaderSettings" />
              <output>{{ paragraphGapLabel }}</output>
            </label>
            <label>
              <span>{{ t('pdf.pageWidth') }}</span>
              <input v-model.number="pageWidthInput" type="range" :min="layoutLimits.pageWidth.min" :max="FULL_PAGE_WIDTH" :step="layoutLimits.pageWidth.step" :aria-valuetext="pageWidthLabel" @change="applyReaderSettings" />
              <output>{{ pageWidthLabel }}</output>
            </label>
            <label :title="t('ebook.prefetchHint')">
              <span>{{ t('pdf.prefetch') }}</span>
              <select v-model="readingLayout.prefetchNextChapter" @change="saveEbookReadingLayout(readingLayout)">
                <option :value="false">{{ t('pdf.prefetchOff') }}</option>
                <option :value="true">{{ t('ebook.prefetchNextChapter') }}</option>
              </select>
            </label>
            <p class="reader-settings__hint">{{ t('ebook.prefetchHint') }}</p>
            <button type="button" class="control-button" @click="resetReaderSettings">{{ t('pdf.resetReadingSettings') }}</button>
          </div>
        </details>
        <details class="reader-shortcuts">
          <summary
            class="icon-button reader-shortcuts__trigger"
            :title="t('ebook.keyboardShortcuts')"
            :aria-label="t('ebook.keyboardShortcuts')"
          >
            <svg class="reader-shortcuts__icon" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
              <path d="M6 9h.01M9 9h.01M12 9h.01M15 9h.01M18 9h.01M6 12.5h.01M9 12.5h.01M12 12.5h.01M15 12.5h.01M18 12.5h.01M7 16h10" />
            </svg>
          </summary>
          <div class="reader-shortcuts__panel">
            <strong>{{ t('ebook.keyboardShortcuts') }}</strong>
            <dl>
              <div class="reader-shortcut-row">
                <dt><kbd>←</kbd><kbd>→</kbd></dt>
                <dd>{{ t('ebook.shortcutChapterNavigation') }}</dd>
              </div>
              <div class="reader-shortcut-row">
                <dt><kbd>PgUp</kbd><kbd>PgDn</kbd></dt>
                <dd>{{ t('ebook.shortcutPageNavigation') }}</dd>
              </div>
              <div class="reader-shortcut-row">
                <dt><kbd>Space</kbd></dt>
                <dd>{{ t('ebook.shortcutScrollDown') }}</dd>
              </div>
              <div class="reader-shortcut-row">
                <dt><kbd>Shift</kbd><span aria-hidden="true">+</span><kbd>Space</kbd></dt>
                <dd>{{ t('ebook.shortcutScrollUp') }}</dd>
              </div>
            </dl>
          </div>
        </details>
        <button
          class="icon-button"
          :class="{ 'icon-button--active': currentBookmark }"
          :title="currentBookmark ? t('ebook.removeCurrentBookmark') : t('ebook.addBookmark')"
          :aria-label="currentBookmark ? t('ebook.removeCurrentBookmark') : t('ebook.addBookmark')"
          :aria-pressed="Boolean(currentBookmark)"
          :disabled="activeBookIsTemporary"
          @click="toggleBookmark"
        >{{ currentBookmark ? '★' : '☆' }}</button>
      </div>
    </header>

    <TranslationFailureNotice :status="translationStatus" :config="config" @retry="retryFailed" />

    <div class="reader-layout" :class="{ 'reader-layout--collapsed': sidebarCollapsed }">
      <aside v-show="!sidebarCollapsed" id="ebook-sidebar" class="reader-sidebar">
        <div class="sidebar-tabs">
          <button :class="{ active: sidebarTab === 'toc' }" @click="sidebarTab = 'toc'">{{ t('ebook.toc') }}</button>
          <button :class="{ active: sidebarTab === 'bookmarks' }" @click="sidebarTab = 'bookmarks'">{{ t('ebook.bookmarks') }}</button>
        </div>
        <nav v-if="sidebarTab === 'toc'" class="sidebar-list">
          <button
            v-for="item in flatToc"
            :key="`${item.href}-${item.depth}`"
            :class="{ 'current-chapter': isCurrentChapter(item.href) }"
            :aria-current="isCurrentChapter(item.href) ? 'location' : undefined"
            :style="{ paddingInlineStart: `${12 + item.depth * 14}px` }"
            @click="display(item.href)"
          >
            {{ item.label }}
          </button>
          <p v-if="!flatToc.length" class="sidebar-empty">{{ t('ebook.noToc') }}</p>
        </nav>
        <div v-else class="sidebar-list bookmark-list">
          <article v-for="bookmark in bookmarks" :key="bookmark.id">
            <button @click="display(bookmark.cfi)">
              <strong>{{ bookmark.chapterLabel || t('ebook.bookmark') }}</strong>
              <span>{{ bookmark.excerpt }}</span>
            </button>
            <button class="bookmark-delete" :aria-label="t('ebook.deleteBookmark')" @click="removeBookmark(bookmark.id)">×</button>
          </article>
          <p v-if="!bookmarks.length" class="sidebar-empty">{{ t('ebook.noBookmarks') }}</p>
        </div>
      </aside>

      <section class="reader-stage">
        <div ref="viewer" class="epub-viewer" />
        <Transition name="continuation">
          <div
            v-if="chapterContinuation.atChapterEnd"
            class="chapter-continuation chapter-continuation--single"
          >
            <button class="chapter-continuation__button" :disabled="chapterNavigationPending" @click="continueReading">
              <span>{{ chapterContinuation.nextHref ? t('ebook.continueNextChapter') : t('ebook.bookFinished') }}</span>
              <strong>{{ chapterContinuation.nextLabel || t('ebook.backToLibrary') }}</strong>
              <b aria-hidden="true">→</b>
            </button>
          </div>
        </Transition>
        <div class="reader-progress">
          <span>{{ Math.round(currentProgress * 100) }}%</span>
          <div class="reader-progress__track"><span :style="{ width: `${Math.round(currentProgress * 100)}%` }" /></div>
        </div>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import browser from 'webextension-polyfill';
import type { NavItem } from 'epubjs';
import { useConfig } from '@/composables/useConfig';
import { useTheme } from '@/composables/useTheme';
import TranslationFailureNotice from '@/components/TranslationFailureNotice.vue';
import { formatTranslationFailure } from '@/entrypoints/utils/translationFailure';
import { isServiceConfigured } from '@/entrypoints/utils/option';
import { resolveLocale } from '@/entrypoints/utils/i18n';
import { EBOOK_BACKUP_EXTENSION, EbookBackupError } from './backup';
import { downloadOriginalBook } from './export';
import { extractLibraryBookMetadata } from './importMetadata';
import { EbookImportError, EbookRepository } from './repository';
import { selectDroppedFile } from './dropImport';
import { getRequestedEbookId } from './url';
import { getLibraryPdfReaderUrl } from '@/entrypoints/pdf/url';
import {
  EbookReaderController,
  extractEpubMetadata,
  findBookmarkAtCfi,
  resolveEbookReaderKeyboardAction,
  type ChapterContinuationState,
  type ReaderLocation,
} from './readerController';
import { loadEbookReadingLayout, loadReaderSettings, saveEbookReadingLayout, saveReaderSettings } from './settings';
import type { TranslationPromptContext } from '@/entrypoints/utils/translationPrompt';
import { EbookTranslationCoordinator, type EbookTranslationStatus } from './translationCoordinator';
import type {
  Bookmark,
  EbookDisplayMode,
  EbookReaderSettings,
  EbookReadingLayout,
  EbookRecord,
  StorageEstimate,
} from './types';
import {
  DEFAULT_EBOOK_READING_LAYOUT,
  DEFAULT_READER_SETTINGS,
  EBOOK_READING_LAYOUT_LIMITS as layoutLimits,
  getEbookFormat,
} from './types';

interface RecentBook {
  record: EbookRecord;
  progress: number;
}

interface FlatNavItem extends NavItem {
  depth: number;
}

const { t, locale } = useI18n();
const { config, loadConfig } = useConfig();
const { actualTheme } = useTheme(config);

const repository = new EbookRepository();
const fileInput = ref<HTMLInputElement>();
const backupFileInput = ref<HTMLInputElement>();
const viewer = ref<HTMLElement>();
const books = ref<RecentBook[]>([]);
const bookmarks = ref<Bookmark[]>([]);
const toc = ref<NavItem[]>([]);
const activeBook = ref<EbookRecord>();
const activeBookIsTemporary = ref(false);
const loadingLibrary = ref(true);
const importing = ref(false);
const backingUp = ref(false);
const restoring = ref(false);
const draggingFile = ref(false);
const errorMessage = ref('');
const noticeMessage = ref('');
const currentProgress = ref(0);
const currentLocationCfi = ref('');
const currentChapterHref = ref('');
const sidebarTab = ref<'toc' | 'bookmarks'>('toc');
// 收起侧栏只在本次阅读中有效，不记忆。
const sidebarCollapsed = ref(false);
const coverUrls = reactive<Record<string, string>>({});
const storageEstimate = reactive<StorageEstimate>({ usage: 0, quota: 0, persisted: false });
const readerSettings = reactive<EbookReaderSettings>({
  fontScale: 100,
  lineHeight: 1.7,
  displayMode: 'bilingual',
});
const readingLayout = reactive<EbookReadingLayout>({ ...DEFAULT_EBOOK_READING_LAYOUT });
// 滑块最左端和最右端各多一格，分别表示「沿用原书段距」和「铺满阅读区」。
const BOOK_PARAGRAPH_GAP = layoutLimits.paragraphGap.min - layoutLimits.paragraphGap.step;
const FULL_PAGE_WIDTH = layoutLimits.pageWidth.max + layoutLimits.pageWidth.step;
const paragraphGapInput = computed({
  get: () => readingLayout.paragraphGap ?? BOOK_PARAGRAPH_GAP,
  set: value => { readingLayout.paragraphGap = value < layoutLimits.paragraphGap.min ? null : value; },
});
const pageWidthInput = computed({
  get: () => readingLayout.pageWidth ?? FULL_PAGE_WIDTH,
  set: value => { readingLayout.pageWidth = value > layoutLimits.pageWidth.max ? null : value; },
});
const paragraphGapLabel = computed(() => readingLayout.paragraphGap === null ? t('ebook.layoutBookDefault') : `${readingLayout.paragraphGap}px`);
const pageWidthLabel = computed(() => readingLayout.pageWidth === null ? t('ebook.layoutFullWidth') : `${readingLayout.pageWidth}px`);
const translationStatus = reactive<EbookTranslationStatus>({ total: 0, completed: 0, failed: 0, running: false });
const translationNotice = ref('');
const needsSettings = ref(false);
const needsEnable = ref(false);
const chapterContinuation = reactive<ChapterContinuationState>({ atChapterEnd: false });
const chapterNavigationPending = ref(false);
// 读过一半再翻译下一章，避免只翻开看看就消耗整章额度。
const PREFETCH_READ_RATIO = 0.5;
let preparingChapterHref = '';
let progressTimer: ReturnType<typeof setTimeout> | undefined;
let lastLocation: ReaderLocation | undefined;
let dragDepth = 0;

const themeLabel = computed(() => t(`ebook.theme${config.value.theme === 'dark' ? 'Dark' : config.value.theme === 'light' ? 'Light' : 'Auto'}`));
const displayModeLabel = computed(() => t(`ebook.display${readerSettings.displayMode === 'original'
  ? 'Original'
  : readerSettings.displayMode === 'translation'
    ? 'Translation'
    : 'Bilingual'}`));

const flatToc = computed(() => {
  const flatten = (items: NavItem[], depth = 0): FlatNavItem[] => items.flatMap(item => [
    { ...item, depth },
    ...flatten(item.subitems ?? [], depth + 1),
  ]);
  return flatten(toc.value);
});

const bookStorageUsage = computed(() => books.value.reduce((total, item) => (
  total + item.record.fileSize + (item.record.coverBlob?.size ?? 0)
), 0));
const libraryBusy = computed(() => importing.value || backingUp.value || restoring.value);

const currentBookmark = computed(() => findBookmarkAtCfi(bookmarks.value, currentLocationCfi.value));

const coordinator = new EbookTranslationCoordinator({
  onStatus(status) {
    Object.assign(translationStatus, status);
    if (!status.running) void prefetchNextChapter();
  },
  captureLocation: () => controller.getCurrentLocation()?.cfi,
  restoreLocation: cfi => controller.restoreAfterLayout(cfi),
  getVariant: () => {
    const { service, model, customModel, from, to, style, system_role, user_role, customProviders } = config.value;
    return JSON.stringify([
      service, model?.[service], customModel?.[service], from, to, style, system_role?.[service], user_role?.[service],
      customProviders?.find(provider => provider.id === service),
    ]);
  },
});

const controller = new EbookReaderController({
  onLocation: handleLocation,
  onChapter: (document, href, label) => {
    currentChapterHref.value = href;
    void translateChapter(document, label);
  },
  onChapterContinuation: state => {
    Object.assign(chapterContinuation, state);
    void prefetchNextChapter();
  },
  onKeyDown: handleReaderKeyDown,
});

onMounted(async () => {
  await loadConfig();
  locale.value = resolveLocale(config.value.uiLocale);
  document.title = t('ebook.libraryTitle');
  Object.assign(readerSettings, await loadReaderSettings());
  Object.assign(readingLayout, await loadEbookReadingLayout());
  await refreshLibrary();
  const requestedBookId = getRequestedEbookId(window.location.search);
  if (requestedBookId) {
    const requestedBook = await repository.getBook(requestedBookId);
    if (requestedBook) await openBook(requestedBook);
  }
  window.addEventListener('pagehide', saveProgressImmediately);
  window.addEventListener('blur', saveProgressImmediately);
  window.addEventListener('keydown', handleReaderKeyDown);
});

onBeforeUnmount(() => {
  saveProgressImmediately();
  coordinator.cancel();
  controller.close();
  repository.close();
  clearCoverUrls();
  window.removeEventListener('pagehide', saveProgressImmediately);
  window.removeEventListener('blur', saveProgressImmediately);
  window.removeEventListener('keydown', handleReaderKeyDown);
});

watch(() => [readingLayout.prefetchNextChapter, readerSettings.displayMode] as const, ([enabled, displayMode]) => {
  if (!enabled || displayMode === 'original') coordinator.cancelPrefetch();
  else void prefetchNextChapter();
});
watch(actualTheme, theme => void controller.applyTheme(theme));
watch(() => config.value.uiLocale, preference => {
  locale.value = resolveLocale(preference);
  document.title = t('ebook.libraryTitle');
});
watch([
  () => config.value.on,
  () => config.value.service,
  () => JSON.stringify(config.value.token),
  () => JSON.stringify(config.value.model),
], () => {
  if (!activeBook.value) return;
  const chapter = controller.getCurrentChapter();
  if (!chapter) return;
  void translateChapter(chapter.document, chapter.label);
});

function chooseFile(): void {
  fileInput.value?.click();
}

function chooseBackupFile(): void {
  backupFileInput.value?.click();
}

async function importFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  await importSelectedFile(file);
}

async function importSelectedFile(file: File): Promise<void> {
  importing.value = true;
  errorMessage.value = '';
  noticeMessage.value = '';
  try {
    const result = await repository.importBook(file, extractLibraryBookMetadata);
    await refreshLibrary();
    await openBook(result.book);
  } catch (error) {
    if (error instanceof EbookImportError && ['INSUFFICIENT_STORAGE', 'QUOTA_EXCEEDED'].includes(error.code)) {
      if (getEbookFormat({ filename: file.name, fileBlob: file }) === 'epub'
        && window.confirm(t('ebook.temporaryReadPrompt'))) await openTemporaryBook(file);
      return;
    }
    errorMessage.value = importErrorText(error);
  } finally {
    importing.value = false;
  }
}

async function backupLibrary(): Promise<void> {
  if (!books.value.length) return;
  backingUp.value = true;
  errorMessage.value = '';
  noticeMessage.value = '';
  try {
    const backup = await repository.createBackup();
    const url = URL.createObjectURL(backup);
    const link = document.createElement('a');
    link.href = url;
    link.download = `onlytranslate-bookshelf-${new Date().toISOString().slice(0, 10)}${EBOOK_BACKUP_EXTENSION}`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    noticeMessage.value = t('ebook.backupComplete', { count: books.value.length });
  } catch {
    errorMessage.value = t('ebook.backupFailed');
  } finally {
    backingUp.value = false;
  }
}

async function restoreLibrary(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || !window.confirm(t('ebook.restoreConfirm'))) return;

  restoring.value = true;
  errorMessage.value = '';
  noticeMessage.value = '';
  try {
    const result = await repository.restoreBackup(file);
    await refreshLibrary();
    noticeMessage.value = t('ebook.restoreComplete', result);
  } catch (error) {
    errorMessage.value = backupErrorText(error);
  } finally {
    restoring.value = false;
  }
}

async function openTemporaryBook(file: File): Promise<void> {
  const metadata = await extractEpubMetadata(await file.arrayBuffer(), file);
  const now = Date.now();
  await openBook({
    bookId: `temporary-${now}`,
    fileBlob: file,
    filename: file.name,
    fileSize: file.size,
    title: metadata.title,
    author: metadata.author,
    coverBlob: metadata.coverBlob,
    addedAt: now,
    lastOpenedAt: now,
  }, true);
}

async function openBook(book: EbookRecord, temporary = false): Promise<void> {
  if (getEbookFormat(book) === 'pdf') {
    window.location.href = getLibraryPdfReaderUrl(book.bookId);
    return;
  }
  errorMessage.value = '';
  activeBook.value = book;
  activeBookIsTemporary.value = temporary;
  currentProgress.value = 0;
  await nextTick();
  if (!viewer.value) return;
  const progress = temporary ? undefined : await repository.getProgress(book.bookId);
  currentProgress.value = progress?.percentage ?? 0;
  currentLocationCfi.value = progress?.cfi ?? '';
  toc.value = await controller.open(viewer.value, book, progress, readerSettings, actualTheme.value, readingLayout);
  bookmarks.value = temporary ? [] : await repository.listBookmarks(book.bookId);
  if (!temporary) await repository.markOpened(book.bookId);
}

async function closeBook(): Promise<void> {
  saveProgressImmediately();
  await leaveReader();
}

async function leaveReader(): Promise<void> {
  coordinator.reset();
  controller.close();
  activeBook.value = undefined;
  activeBookIsTemporary.value = false;
  sidebarCollapsed.value = false;
  toc.value = [];
  bookmarks.value = [];
  currentChapterHref.value = '';
  currentLocationCfi.value = '';
  lastLocation = undefined;
  Object.assign(chapterContinuation, {
    atChapterEnd: false,
    previousHref: undefined,
    previousLabel: undefined,
    nextHref: undefined,
    nextLabel: undefined,
  });
  await refreshLibrary();
}

async function removeBook(book: EbookRecord): Promise<void> {
  if (!window.confirm(t('ebook.removeConfirm', { title: book.title }))) return;
  await repository.removeBook(book.bookId);
  await refreshLibrary();
}

function exportBook(book: EbookRecord): void {
  try {
    downloadOriginalBook(book);
  } catch {
    window.alert(t('ebook.exportFailed'));
  }
}

async function toggleBookmark(): Promise<void> {
  if (!activeBook.value || activeBookIsTemporary.value) return;
  if (currentBookmark.value) {
    await repository.removeBookmark(currentBookmark.value.id);
    bookmarks.value = await repository.listBookmarks(activeBook.value.bookId);
    return;
  }
  const draft = controller.getBookmarkDraft(activeBook.value.bookId);
  if (!draft) return;
  const result = await repository.addBookmark(draft);
  bookmarks.value = await repository.listBookmarks(activeBook.value.bookId);
  currentLocationCfi.value = result.bookmark.cfi;
  sidebarTab.value = 'bookmarks';
}

async function removeBookmark(id: string): Promise<void> {
  if (!activeBook.value) return;
  await repository.removeBookmark(id);
  bookmarks.value = await repository.listBookmarks(activeBook.value.bookId);
}

async function translateChapter(document: Document, chapterLabel: string): Promise<void> {
  translationNotice.value = '';
  needsSettings.value = false;
  needsEnable.value = false;
  if (!config.value.on) {
    coordinator.cancel();
    translationNotice.value = t('ebook.translationDisabled');
    needsEnable.value = true;
    return;
  }
  if (!isServiceConfigured(config.value.service, config.value)) {
    coordinator.cancel();
    translationNotice.value = t('ebook.serviceNotConfigured');
    needsSettings.value = true;
    return;
  }
  await coordinator.start(document, chapterTranslationContext(), readerSettings.displayMode, currentChapterHref.value);
}

function chapterTranslationContext(): TranslationPromptContext {
  return { scene: 'ebook', title: activeBook.value?.title ?? '' };
}

function canPrefetchNextChapter(href: string | undefined): href is string {
  const { total, completed, failed, running } = translationStatus;
  return Boolean(href)
    && readingLayout.prefetchNextChapter
    && readerSettings.displayMode !== 'original'
    && Boolean(config.value.on)
    && isServiceConfigured(config.value.service, config.value)
    // 换章过程中，进度仍属于上一章，此时不能判断。
    && controller.getCurrentChapter()?.href === currentChapterHref.value
    && !running
    && completed + failed >= total
    // 整章都没译成时，多半是服务或额度问题，不再继续发送请求。
    && (total === 0 || completed > 0)
    // 已因限流停下，等用户决定是否继续。
    && translationStatus.failureReason !== 'rateLimit'
    && controller.getChapterReadRatio() >= PREFETCH_READ_RATIO;
}

/** 本章译完并读过一半后，在后台提前翻译下一章。滚动时会反复调用，每章只执行一次。 */
async function prefetchNextChapter(): Promise<void> {
  const { nextHref } = chapterContinuation;
  if (!canPrefetchNextChapter(nextHref)) return;
  if (preparingChapterHref === nextHref || coordinator.hasPrefetched(nextHref)) return;
  preparingChapterHref = nextHref;
  try {
    const chapter = await controller.loadNextChapter();
    if (!chapter || chapter.href !== chapterContinuation.nextHref || !canPrefetchNextChapter(chapter.href)) return;
    void coordinator.prefetch(chapter.document, chapterTranslationContext(), chapter.href);
  } catch {
    // 提前翻译失败不打扰阅读，换到该章时会按正常流程加载和翻译。
  } finally {
    preparingChapterHref = '';
  }
}

function retryFailed(): void {
  void coordinator.retryFailed();
}

async function retranslateCurrentChapter(): Promise<void> {
  translationNotice.value = '';
  needsSettings.value = false;
  needsEnable.value = false;
  if (!config.value.on) {
    translationNotice.value = t('ebook.translationDisabled');
    needsEnable.value = true;
    return;
  }
  if (!isServiceConfigured(config.value.service, config.value)) {
    translationNotice.value = t('ebook.serviceNotConfigured');
    needsSettings.value = true;
    return;
  }
  const result = await coordinator.retranslate();
  if (result === 'failed') {
    const reason = translationStatus.failureReason;
    translationNotice.value = [t('ebook.retranslateFailed'), reason && formatTranslationFailure(reason, config.value, t, translationStatus)]
      .filter(Boolean).join(' ');
  }
  if (result === 'empty') translationNotice.value = t('ebook.noTranslatableContent');
}

function handleLocation(location: ReaderLocation): void {
  const chapterChanged = Boolean(lastLocation && lastLocation.chapterHref !== location.chapterHref);
  lastLocation = location;
  currentProgress.value = location.percentage;
  currentLocationCfi.value = location.cfi;
  if (activeBookIsTemporary.value) return;
  if (chapterChanged) {
    saveProgressImmediately();
    return;
  }
  if (progressTimer) clearTimeout(progressTimer);
  progressTimer = setTimeout(saveProgressImmediately, 500);
}

function saveProgressImmediately(): void {
  if (progressTimer) clearTimeout(progressTimer);
  progressTimer = undefined;
  const book = activeBook.value;
  const location = controller.getCurrentLocation() ?? lastLocation;
  if (!book || !location || activeBookIsTemporary.value) return;
  void repository.saveProgress({
    bookId: book.bookId,
    cfi: location.cfi,
    chapterHref: location.chapterHref,
    percentage: location.percentage,
    updatedAt: Date.now(),
  });
}

async function applyReaderSettings(): Promise<void> {
  await Promise.all([saveReaderSettings({ ...readerSettings }), saveEbookReadingLayout(readingLayout)]);
  await controller.applySettings(readerSettings, readingLayout);
}

function resetReaderSettings(): void {
  readerSettings.fontScale = DEFAULT_READER_SETTINGS.fontScale;
  readerSettings.lineHeight = DEFAULT_READER_SETTINGS.lineHeight;
  Object.assign(readingLayout, DEFAULT_EBOOK_READING_LAYOUT);
  void applyReaderSettings();
}

async function toggleSidebar(): Promise<void> {
  const cfi = controller.getCurrentLocation()?.cfi;
  sidebarCollapsed.value = !sidebarCollapsed.value;
  await nextTick();
  await controller.relayout(cfi);
}

function display(target: string): void {
  void controller.display(target);
}

async function continueToPreviousChapter(): Promise<boolean> {
  return navigateToAdjacentChapter('previous');
}

async function continueToNextChapter(): Promise<boolean> {
  return navigateToAdjacentChapter('next');
}

async function navigateToAdjacentChapter(direction: 'previous' | 'next'): Promise<boolean> {
  const href = direction === 'previous' ? chapterContinuation.previousHref : chapterContinuation.nextHref;
  if (!href || chapterNavigationPending.value) return false;

  chapterNavigationPending.value = true;
  chapterContinuation.atChapterEnd = false;
  try {
    return direction === 'previous'
      ? await controller.continueToPreviousChapter()
      : await controller.continueToNextChapter();
  } finally {
    chapterNavigationPending.value = false;
  }
}

async function continueReading(): Promise<void> {
  const hasNextChapter = Boolean(chapterContinuation.nextHref);
  if (hasNextChapter) {
    await continueToNextChapter();
    return;
  }
  chapterContinuation.atChapterEnd = false;
  if (progressTimer) clearTimeout(progressTimer);
  progressTimer = undefined;
  const book = activeBook.value;
  const location = controller.getCurrentLocation() ?? lastLocation;
  if (book && location && !activeBookIsTemporary.value) {
    await repository.saveProgress({
      bookId: book.bookId,
      cfi: location.cfi,
      chapterHref: location.chapterHref,
      percentage: 1,
      updatedAt: Date.now(),
    });
  }
  await leaveReader();
}

function handleReaderKeyDown(event: KeyboardEvent): void {
  if (!activeBook.value) return;

  const action = resolveEbookReaderKeyboardAction(event);
  if (!action) return;

  if (action === 'previous-chapter') {
    if (!chapterContinuation.previousHref || chapterNavigationPending.value) return;
    event.preventDefault();
    void continueToPreviousChapter();
    return;
  }

  if (action === 'next-chapter') {
    if (!chapterContinuation.nextHref || chapterNavigationPending.value) return;
    event.preventDefault();
    void continueToNextChapter();
    return;
  }

  const didScroll = controller.scrollByViewport(action === 'page-up' ? -1 : 1);
  if (didScroll) event.preventDefault();
}

function isCurrentChapter(href: string): boolean {
  const normalize = (value: string) => value.split('#')[0].replace(/^\.\//, '');
  return normalize(href) === normalize(currentChapterHref.value);
}

function handleDragEnter(event: DragEvent): void {
  if (!hasDraggedFiles(event) || libraryBusy.value) return;
  dragDepth += 1;
  draggingFile.value = true;
}

function handleDragOver(event: DragEvent): void {
  if (!hasDraggedFiles(event) || libraryBusy.value || !event.dataTransfer) return;
  event.dataTransfer.dropEffect = 'copy';
}

function handleDragLeave(event: DragEvent): void {
  if (!hasDraggedFiles(event)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) draggingFile.value = false;
}

async function handleDrop(event: DragEvent): Promise<void> {
  dragDepth = 0;
  draggingFile.value = false;
  if (libraryBusy.value || !event.dataTransfer) return;
  const selection = selectDroppedFile(event.dataTransfer.files);
  if (!selection.file) {
    if (selection.error === 'MULTIPLE') errorMessage.value = t('ebook.dropSingleFile');
    return;
  }
  await importSelectedFile(selection.file);
}

function hasDraggedFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files');
}

function openSettings(): void {
  void browser.runtime.openOptionsPage();
}

function enableTranslation(): void {
  config.value.on = true;
}

function cycleDisplayMode(): void {
  const displayModes: EbookDisplayMode[] = ['original', 'bilingual', 'translation'];
  const current = displayModes.indexOf(readerSettings.displayMode);
  readerSettings.displayMode = displayModes[(current + 1) % displayModes.length];
  coordinator.setDisplayMode(readerSettings.displayMode);
  void saveReaderSettings({ ...readerSettings });
}

function cycleTheme(): void {
  const themes = ['auto', 'light', 'dark'] as const;
  const current = themes.indexOf(config.value.theme as typeof themes[number]);
  config.value.theme = themes[(current + 1) % themes.length];
}

async function refreshLibrary(): Promise<void> {
  loadingLibrary.value = true;
  clearCoverUrls();
  const records = await repository.listRecentBooks();
  books.value = await Promise.all(records.map(async record => ({
    record,
    progress: (await repository.getProgress(record.bookId))?.percentage ?? 0,
  })));
  records.forEach(record => {
    if (record.coverBlob) coverUrls[record.bookId] = URL.createObjectURL(record.coverBlob);
  });
  Object.assign(storageEstimate, await repository.estimateStorage());
  loadingLibrary.value = false;
}

function clearCoverUrls(): void {
  Object.values(coverUrls).forEach(url => URL.revokeObjectURL(url));
  Object.keys(coverUrls).forEach(key => delete coverUrls[key]);
}

function importErrorText(error: unknown): string {
  if (!(error instanceof EbookImportError)) return t('ebook.importFailed');
  const keyByCode: Record<EbookImportError['code'], string> = {
    INVALID_FILE: 'ebook.invalidFile',
    EMPTY_FILE: 'ebook.emptyFile',
    INSUFFICIENT_STORAGE: 'ebook.insufficientStorage',
    QUOTA_EXCEEDED: 'ebook.insufficientStorage',
    PARSE_FAILED: 'ebook.parseFailed',
  };
  return t(keyByCode[error.code]);
}

function backupErrorText(error: unknown): string {
  if (!(error instanceof EbookBackupError)) return t('ebook.restoreFailed');
  if (error.code === 'UNSUPPORTED_VERSION') return t('ebook.unsupportedBackup');
  if (error.code === 'INSUFFICIENT_STORAGE') return t('ebook.insufficientStorage');
  return t('ebook.invalidBackup');
}

function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat(String(locale.value), { dateStyle: 'medium' }).format(timestamp);
}

function getPdfCoverTitle(book: EbookRecord): string {
  const title = book.title.trim() || book.filename
  return title
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / (1024 ** index)).toFixed(index > 1 ? 1 : 0)} ${units[index]}`;
}
</script>
