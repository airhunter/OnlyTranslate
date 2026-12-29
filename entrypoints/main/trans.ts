import { checkConfig, skipNode } from "../utils/check";
import { cache } from "../utils/cache";
import { options } from "../utils/option";
import { insertFailedTip, insertLoadingSpinner, showExtensionReloadedTip } from "../utils/icon";
import { styles } from "@/entrypoints/utils/constant";
import {
    getTranslatableTextWithProtectedInline,
    hasExcludedTranslatableTextBoundary,
    removeExcludedTranslatableTextContent,
    grabNode,
    renderTextWithProtectedInline,
    type GrabAllNodeOptions,
    DIRECT_TEXT_TARGET_ATTR,
    cleanupDirectTextTargets,
    unwrapDirectTextTarget
} from "@/entrypoints/main/dom";
import { throttle } from "@/entrypoints/utils/common";
import { afterBilingualAppendCompatFn } from "@/entrypoints/main/compat";
import { getMainDomain } from "@/entrypoints/utils/domain";
import { siteProfiles } from '@/entrypoints/main/siteProfiles';
import { config } from "@/entrypoints/utils/config";
import { getBackgroundTranslationSlotLimit } from "@/entrypoints/utils/translateQueue";
import {
    isTranslationCancelledError,
    isExtensionContextInvalidatedError,
    translateText,
    cancelAllTranslations,
    type TranslateOptions
} from '@/entrypoints/utils/translateApi';
import { resolveTranslationDirection, shouldTranslateText } from "@/entrypoints/utils/translationDirection";
import { createTranslationDiagnosticId } from '@/entrypoints/utils/translationDiagnostics';
import { t } from '@/entrypoints/utils/i18n/page';
import { hideRateLimitNotice, showRateLimitNotice } from '@/entrypoints/main/rateLimitNotice';
import { clearRateLimitStop } from '@/entrypoints/utils/rateLimitStop';
import { isRateLimitError, resolveRetryAfterSeconds } from '@/entrypoints/utils/translationFailure';
import { type TranslationPromptContext } from '@/entrypoints/utils/translationPrompt';
import {
    hasTranslationOnlyRecord,
    hasVisibleTranslationOnlyChange,
    hasTranslationOnlySourceChanged,
    isPreparedTranslationOnlyCurrent,
    applyTranslationOnly,
    prepareTranslationOnly,
    withTranslationOnlyLineSeparators,
    restoreAllTranslationOnly,
    restoreTranslationOnly,
} from '@/entrypoints/main/translationOnly';
import {
    isCompactTranslationTarget, resolveBilingualControlTarget, prepareCompactBilingualTarget, prepareBilingualClipping, prepareBilingualCardFlow, setTranslationStyle,
    restoreAllBilingualLayouts, restoreBilingualLayout, isOriginalWrappingMutation, BILINGUAL_ORIGINAL_CLASS,
    BILINGUAL_LABEL_ATTR, prepareBilingualTextFlow, normalizeBilingualSourceStyles,
} from '@/entrypoints/main/translationLayout';
import { getTranslatableText, resolveAutoTranslationTarget, resolveAutoTranslationTargetAsync } from '@/entrypoints/main/translationTarget';
import { invalidateScanCache } from '@/entrypoints/main/translationTarget/scanContext';
import { isFullPageExcludedText, isFullPageTargetProtected } from '@/entrypoints/main/translationTarget/fullPage';
import { isElementSelfHidden } from '@/entrypoints/utils/domVisibility';
import { isPageTranslationOptedOut } from '@/entrypoints/utils/pageTranslateOptOut';
import {
    collectDynamicTranslationNodes as collectDynamicTargetNodes,
    getDynamicTranslationScanRoot,
    isInTranslationScope as isDynamicInTranslationScope
} from '@/entrypoints/main/translationTarget/dynamic';
import { decideTranslationTarget, isVisibleForTranslation, getBilingualAppendTarget as getTranslationTargetAppendTarget } from '@/entrypoints/main/translationTarget/decision';
import {
    BILINGUAL_CONTENT_CLASS,
    BILINGUAL_TEXT_CLASS,
    BILINGUAL_WRAPPER_CLASS,
    TRANSLATED_ATTR,
    TRANSLATED_ID_ATTR
} from '@/entrypoints/main/translationTarget/constants';
import {
    composedContains,
    composedClosest,
    getComposedParentElement,
    isManagedComposedSubtree,
    querySelectorAllComposed
} from '@/entrypoints/main/translationTarget/composedTree';
import { discoverScanShadowRoots, isElementVisible } from '@/entrypoints/main/translationTarget/scanContext';
import shadowTranslationStyles from '@/entrypoints/style.css?inline';
import { canRestorePage, publishPageTranslationStatus, type PageTranslationStatus } from '@/entrypoints/utils/pageTranslationStatus';
import { encodeInlineLinkRequest, getSmartInlineLinkPolicy, getSmartInlineLinkResolver, prepareInlineLinkTranslation, preserveInlineLink, renderInlineLinkTranslation, shouldPreserveBilingualParagraphs } from './inlineLinks';

// style 只进入合并后的动态队列，用于捕获组件直接通过内联样式切换正文显隐的情况；
// 回调本身不读取布局，避免把动画 mutation 的成本放在 Observer 回调中。
const DYNAMIC_MUTATION_ATTRIBUTES = ['class', 'style', 'hidden', 'aria-hidden', 'aria-expanded', 'open', 'translate', 'contenteditable', 'role', 'aria-level'];
const PRIMARY_HEADING_SELECTOR = 'h1, [role="heading"][aria-level="1"]';
const ACTIVE_TRANSLATION_STATUS_SELECTOR = '.only-translate-loading, .only-translate-failure, .only-translate-retry-wrapper';
const BACKGROUND_TRANSLATION_START_DELAY = 1000;
const BACKGROUND_TRANSLATION_INTERVAL = 250;

const translationState = {
    hoverTimer: undefined as ReturnType<typeof setTimeout> | undefined,
    backgroundTimer: null as ReturnType<typeof setTimeout> | null,
    htmlSet: new Set<string>(),
    originalContents: new Map<string, string>(),
    isAutoTranslating: false,
    activeScope: null as string | null,
    observer: null as IntersectionObserver | null,
    mutationObserver: null as MutationObserver | null,
    rootMutationObserver: null as MutationObserver | null,
    titleMutationObserver: null as MutationObserver | null,
    navigationTimer: null as ReturnType<typeof setTimeout> | null,
    dynamicScanTimer: null as number | null,
    nodeIdCounter: 0,
    sessionVersion: 0,
    shadowRoots: new Set<ShadowRoot>(),
    observedShadowRoots: new Set<ShadowRoot>(),
    styledShadowRoots: new Set<ShadowRoot>(),
    translatedHosts: new Set<HTMLElement>(),
    slotChangeHandler: null as EventListener | null,
    targetCollectionController: null as AbortController | null
};

let sharedShadowStyleSheet: CSSStyleSheet | null = null;

const translationDisplayModes = new Map<string, 'bilingual' | 'single'>();

let hasReportedInvalidatedExtensionContext = false;
let pageTranslationStatus: PageTranslationStatus = { phase: 'idle' };

function reportPageTranslation(status: PageTranslationStatus): void {
    if (status.phase === pageTranslationStatus.phase
        && (!('source' in status) || ('source' in pageTranslationStatus && status.source === pageTranslationStatus.source))
        && (status.phase !== 'failed' || (pageTranslationStatus.phase === 'failed' && status.reason === pageTranslationStatus.reason))
        && (status.phase !== 'empty' || (pageTranslationStatus.phase === 'empty' && status.reason === pageTranslationStatus.reason))) return;
    pageTranslationStatus = status;
    publishPageTranslationStatus(status);
}

function getWebpagePromptContext(_node: HTMLElement | null = null): TranslationPromptContext {
    return {
        scene: 'webpage',
        title: document.title,
    };
}

function getHoverPromptContext(_node: Node | null = null): TranslationPromptContext {
    return {
        scene: 'hover',
        title: document.title,
    };
}

export const originalContents = translationState.originalContents;

function setAutoTranslating(value: boolean): void {
    translationState.isAutoTranslating = value;
}

function clearHoverTimer(): void {
    if (translationState.hoverTimer !== undefined) {
        clearTimeout(translationState.hoverTimer);
        translationState.hoverTimer = undefined;
    }
}

function clearBackgroundTranslationTimer(): void {
    if (translationState.backgroundTimer !== null) {
        clearTimeout(translationState.backgroundTimer);
        translationState.backgroundTimer = null;
    }
}

function clearDynamicScanTimer(): void {
    if (translationState.dynamicScanTimer !== null) {
        clearTimeout(translationState.dynamicScanTimer);
        translationState.dynamicScanTimer = null;
    }
}

function removeShadowRootListeners(): void {
    if (translationState.slotChangeHandler) {
        translationState.observedShadowRoots.forEach(root => {
            root.removeEventListener('slotchange', translationState.slotChangeHandler!, true);
        });
    }
    translationState.slotChangeHandler = null;
    translationState.observedShadowRoots.clear();
}

function ensureShadowTranslationStyles(node: Element): void {
    const root = node.getRootNode();
    if (!(root instanceof ShadowRoot) || translationState.styledShadowRoots.has(root)) return;

    try {
        if (!sharedShadowStyleSheet) {
            sharedShadowStyleSheet = new CSSStyleSheet();
            sharedShadowStyleSheet.replaceSync(shadowTranslationStyles);
        }
        if (!root.adoptedStyleSheets.includes(sharedShadowStyleSheet)) {
            root.adoptedStyleSheets = [...root.adoptedStyleSheets, sharedShadowStyleSheet];
        }
    } catch (_) {
        const style = document.createElement('style');
        style.dataset.onlyTranslateShadowStyle = 'true';
        style.textContent = shadowTranslationStyles;
        root.appendChild(style);
    }
    translationState.styledShadowRoots.add(root);
}

function removeShadowTranslationStyle(root: ShadowRoot): void {
    root.querySelectorAll('style[data-only-translate-shadow-style="true"]').forEach(style => style.remove());
    try {
        if (sharedShadowStyleSheet && root.adoptedStyleSheets.includes(sharedShadowStyleSheet)) {
            root.adoptedStyleSheets = root.adoptedStyleSheets.filter(sheet => sheet !== sharedShadowStyleSheet);
        }
    } catch (_) {}
    translationState.styledShadowRoots.delete(root);
}

function removeShadowTranslationStyles(): void {
    Array.from(translationState.styledShadowRoots).forEach(removeShadowTranslationStyle);
    translationState.styledShadowRoots.clear();
}

function stopForInvalidatedExtensionContext(error: unknown, failedNode: HTMLElement): boolean {
    if (!isExtensionContextInvalidatedError(error)) return false;
    if (hasReportedInvalidatedExtensionContext) {
        clearUnfinishedAutoTranslation(failedNode);
        return true;
    }

    hasReportedInvalidatedExtensionContext = true;
    translationState.sessionVersion += 1;
    const unfinishedNodes = new Set<HTMLElement>([failedNode]);
    querySelectorAllComposed<HTMLElement>('.only-translate-loading', translationState.shadowRoots).forEach(element => {
        if (element.parentElement) unfinishedNodes.add(element.parentElement);
        element.remove();
    });
    setAutoTranslating(false);
    if (pageTranslationStatus.phase === 'pending') {
        reportPageTranslation({ phase: 'failed', source: pageTranslationStatus.source });
    }
    translationState.targetCollectionController?.abort();
    translationState.targetCollectionController = null;
    clearHoverTimer();
    clearBackgroundTranslationTimer();
    clearDynamicScanTimer();
    translationState.observer?.disconnect();
    translationState.observer = null;
    translationState.mutationObserver?.disconnect();
    translationState.mutationObserver = null;
    translationState.rootMutationObserver?.disconnect();
    translationState.rootMutationObserver = null;
    translationState.titleMutationObserver?.disconnect();
    translationState.titleMutationObserver = null;
    removeShadowRootListeners();
    clearNavigationRestartTimer();
    cancelAllTranslations();
    unfinishedNodes.forEach(clearUnfinishedAutoTranslation);
    clearStaleBilingualTranslationMarkers();
    translationState.shadowRoots.forEach(root => clearStaleBilingualTranslationMarkers(root));
    removeShadowTranslationStyles();
    hideRateLimitNotice();
    showExtensionReloadedTip();
    return true;
}

interface AutoTranslateTarget {
    contentRoot: Element;
    nodes: Element[];
    grabOptions?: GrabAllNodeOptions;
}

type TranslationRequestOptions = Pick<TranslateOptions, 'allowBatch' | 'priority' | 'diagnostics' | 'stopOnRateLimit'> & {
    validateTarget?: () => boolean;
    onPageResult?: (result: 'visible' | 'failed') => void;
    /** 整页翻译被限流时统一处理，不在段落上单独报错。 */
    onRateLimited?: (error: unknown) => void;
    allowedPageTranslateRoot?: Element;
    retryPageTarget?: (retry: () => Promise<void>) => void;
};

interface BilingualTranslationOptions extends TranslationRequestOptions {
    removeExisting?: boolean;
}

function isManagedTranslationNode(node: Node): boolean {
    if (!(node instanceof Element)) return false;
    return isManagedComposedSubtree(node);
}

export function collectDynamicTranslationNodes(
    root: Element,
    contentRoot: Element,
    scope: string,
    grabOptions: GrabAllNodeOptions = {}
): Element[] {
    return collectDynamicTargetNodes(root, contentRoot, scope, grabOptions);
}

export function resolveAutoTranslateTarget(scope: string): AutoTranslateTarget {
    return resolveAutoTranslationTarget(scope);
}

function translateFirstLineText(textNode: Text, origin: string): void {
    const diagnostics = {
        sessionId: createTranslationDiagnosticId('hover'),
        scene: 'hover' as const,
        startedAt: Date.now(),
        pageUrl: document.location.href,
    };
    translateText(origin, getHoverPromptContext(textNode), { diagnostics })
        .then((text: string) => {
            textNode.textContent = text;
            notifyDiagnosticVisible({ diagnostics });
        })
        .catch((error: Error) => {
            if (isTranslationCancelledError(error)) return;
            console.error('翻译失败:', error);
        });
}

function shouldStartTranslation(node: HTMLElement): boolean {
    const translatableText = getTranslatableText(node);
    return Boolean(translatableText.trim()) && shouldTranslateText(translatableText);
}

function clearUnfinishedAutoTranslation(node: HTMLElement): void {
    if (!node.hasAttribute(TRANSLATED_ATTR)) return;
    if (findOwnedClassName(node, BILINGUAL_CONTENT_CLASS) || hasTranslationOnlyRecord(node)) return;

    clearTranslationHostMarkers(node);
}

function clearTranslationHostMarkers(node: HTMLElement): void {
    const nodeId = node.getAttribute(TRANSLATED_ID_ATTR);
    if (nodeId) {
        originalContents.delete(nodeId);
        translationDisplayModes.delete(nodeId);
        node.removeAttribute(TRANSLATED_ID_ATTR);
    }
    node.removeAttribute(TRANSLATED_ATTR);
    if (node.classList.contains(BILINGUAL_WRAPPER_CLASS)) node.classList.remove(BILINGUAL_WRAPPER_CLASS);
    translationState.translatedHosts.delete(node);
}

interface TranslationAttemptSnapshot {
    sourceText: string;
    sourceHTML: string;
    nodeId: string | null;
    sessionVersion: number;
    validateTarget?: () => boolean;
}

function normalizeTranslationSource(value: string): string {
    return value.replace(/\s+/g, ' ').trim();
}

function captureTranslationAttempt(node: HTMLElement, sourceText: string, validateTarget?: () => boolean): TranslationAttemptSnapshot {
    const sourceClone = node.cloneNode(true) as HTMLElement;
    normalizeBilingualSourceStyles(node, sourceClone);
    sourceClone.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}, ${ACTIVE_TRANSLATION_STATUS_SELECTOR}`).forEach(element => element.remove());
    sourceClone.querySelectorAll(`.${BILINGUAL_ORIGINAL_CLASS}`).forEach(wrapper => wrapper.replaceWith(...Array.from(wrapper.childNodes)));
    sourceClone.querySelectorAll(`[${BILINGUAL_LABEL_ATTR}]`).forEach(label => label.removeAttribute(BILINGUAL_LABEL_ATTR));
    removeExcludedTranslatableTextContent(sourceClone);
    return {
        sourceText: normalizeTranslationSource(sourceText),
        sourceHTML: sourceClone.innerHTML,
        nodeId: node.getAttribute(TRANSLATED_ID_ATTR),
        sessionVersion: translationState.sessionVersion,
        validateTarget,
    };
}

function isTranslationAttemptCurrent(node: HTMLElement, attempt: TranslationAttemptSnapshot): boolean {
    if (!node.isConnected) return false;
    if (attempt.sessionVersion !== translationState.sessionVersion) return false;
    if (attempt.nodeId && node.getAttribute(TRANSLATED_ID_ATTR) !== attempt.nodeId) return false;
    if (attempt.validateTarget && !attempt.validateTarget()) return false;
    const currentAttempt = captureTranslationAttempt(node, getTranslatableText(node));
    return currentAttempt.sourceText === attempt.sourceText && currentAttempt.sourceHTML === attempt.sourceHTML;
}

function discardStaleTranslationAttempt(
    node: HTMLElement,
    nodeOuterHTML: string,
    attempt: TranslationAttemptSnapshot,
): void {
    if (attempt.sessionVersion !== translationState.sessionVersion) return;
    translationState.htmlSet.delete(nodeOuterHTML);
    // 同一宿主可能已经因动态更新启动了下一轮翻译；旧请求不能清掉新一轮的标记和状态。
    if (!attempt.nodeId || node.getAttribute(TRANSLATED_ID_ATTR) !== attempt.nodeId) return;
    const wasAutomaticTarget = node.hasAttribute(TRANSLATED_ATTR);
    clearUnfinishedAutoTranslation(node);
    if (wasAutomaticTarget && translationState.isAutoTranslating && node.isConnected) {
        translationState.observer?.observe(node);
    }
}

function clearNavigationRestartTimer(): void {
    if (translationState.navigationTimer !== null) {
        clearTimeout(translationState.navigationTimer);
        translationState.navigationTimer = null;
    }
}

function clearStaleBilingualTranslationMarkers(root: ParentNode = document.body): void {
    const translatedSelector = `[${TRANSLATED_ATTR}="true"]`;
    const translatedElements = Array.from(root.querySelectorAll<HTMLElement>(translatedSelector));
    if (root instanceof HTMLElement && root.matches(translatedSelector)) {
        translatedElements.unshift(root);
    }

    translatedElements.forEach(element => {
        if (findOwnedClassName(element, BILINGUAL_CONTENT_CLASS) || hasTranslationOnlyRecord(element)) return;
        if (element.matches(ACTIVE_TRANSLATION_STATUS_SELECTOR)) return;
        if (element.querySelector(ACTIVE_TRANSLATION_STATUS_SELECTOR)) return;

        clearUnfinishedAutoTranslation(element);
    });
}

// 恢复原文内容
export function restoreOriginalContent() {
    // 取消所有等待中的翻译任务
    cancelAllTranslations();
    hideRateLimitNotice();
    translationState.targetCollectionController?.abort();
    translationState.targetCollectionController = null;
    setAutoTranslating(false);
    translationState.activeScope = null;
    translationState.sessionVersion += 1;
    reportPageTranslation({ phase: 'idle' });
    restoreAllBilingualLayouts();

    restoreAllTranslationOnly().forEach(node => {
        clearTranslationHostMarkers(node);
    });
    
    // 1. 遍历所有已翻译的节点
    const translatedHosts = new Set<HTMLElement>([
        ...translationState.translatedHosts,
        ...querySelectorAllComposed<HTMLElement>(`[${TRANSLATED_ATTR}="true"]`, translationState.shadowRoots)
    ]);
    translatedHosts.forEach(node => {
        node.querySelectorAll(`.${BILINGUAL_CONTENT_CLASS}`).forEach(element => element.remove());
        clearTranslationHostMarkers(node);
    });
    
    // 2. 移除所有翻译内容元素
    querySelectorAllComposed(`.${BILINGUAL_CONTENT_CLASS}`, translationState.shadowRoots).forEach(element => {
        element.remove();
    });

    querySelectorAllComposed(`.${BILINGUAL_WRAPPER_CLASS}`, translationState.shadowRoots).forEach(element => {
        element.classList.remove(BILINGUAL_WRAPPER_CLASS);
    });
    
    // 3. 移除所有翻译过程中添加的加载动画和错误提示
    querySelectorAllComposed('.only-translate-loading, .only-translate-retry-wrapper', translationState.shadowRoots).forEach(element => {
        element.remove();
    });
    querySelectorAllComposed('.only-translate-failure', translationState.shadowRoots).forEach(element => {
        element.classList.remove('only-translate-failure');
    });

    querySelectorAllComposed(`[${DIRECT_TEXT_TARGET_ATTR}="true"]`, translationState.shadowRoots).forEach(element => {
        unwrapDirectTextTarget(element);
    });
    
    // 4. 清空存储的原始内容
    originalContents.clear();
    translationDisplayModes.clear();
    translationState.translatedHosts.clear();
    
    // 5. 停止所有观察器
    if (translationState.observer) {
        translationState.observer.disconnect();
        translationState.observer = null;
    }
    if (translationState.mutationObserver) {
        translationState.mutationObserver.disconnect();
        translationState.mutationObserver = null;
    }
    if (translationState.rootMutationObserver) {
        translationState.rootMutationObserver.disconnect();
        translationState.rootMutationObserver = null;
    }
    translationState.titleMutationObserver?.disconnect();
    translationState.titleMutationObserver = null;
    removeShadowRootListeners();
    clearDynamicScanTimer();
    clearBackgroundTranslationTimer();
    clearNavigationRestartTimer();
    const tempStyleElements = querySelectorAllComposed('style[data-fr-temp-style]', translationState.shadowRoots);
    tempStyleElements.forEach(el => el.remove());
    removeShadowTranslationStyles();
    translationState.shadowRoots.clear();
    
    // 6. 重置所有翻译相关的状态
    translationState.htmlSet.clear(); // 清空防抖集合
    translationState.nodeIdCounter = 0; // 重置节点ID计数器
    hasReportedInvalidatedExtensionContext = false;
    
}

// 自动翻译整个页面的功能
export function autoTranslateEnglishPage(scopeOverride?: string, manual = false) {
    // 如果已经在翻译中，则返回
    if (translationState.isAutoTranslating) {
        if (canRestorePage(pageTranslationStatus)) return;
        restoreOriginalContent();
    }

    translationState.sessionVersion += 1;
    setAutoTranslating(true);
    const sessionVersion = translationState.sessionVersion;
    const controller = new AbortController();
    translationState.targetCollectionController = controller;
    reportPageTranslation({ phase: 'pending', source: manual ? 'manual' : 'auto' });
    void startAutoTranslation(scopeOverride, sessionVersion, controller, manual);
}

export function togglePageTranslation(manual: boolean) {
    if (canRestorePage(pageTranslationStatus)) restoreOriginalContent();
    else autoTranslateEnglishPage(undefined, manual);
}

async function startAutoTranslation(
    scopeOverride: string | undefined,
    sessionVersion: number,
    controller: AbortController,
    manual: boolean
): Promise<void> {
    const source = manual ? 'manual' : 'auto';

    // 获取当前页面的语言（暂时注释，存在识别问题）
    // const text = document.documentElement.innerText || '';
    // const cleanText = text.replace(/[\s\u3000]+/g, ' ').trim().slice(0, 500);
    // const language = detectlang(cleanText);
    // console.log('当前页面语言：', language);
    // const to = config.to;
    // if (to.includes(language)) {
    //     console.log('目标语言与当前页面语言相同，不进行翻译');
    //     return;
    // }
    // console.log('当前页面非目标语言，开始翻译');

    // scope 优先取 popup 显式传入的值，再 fallback 到 config 单例（悬浮球等其他入口）
    const scope = scopeOverride ?? config.translationScope;
    translationState.activeScope = scope;
    const pageRoot = document.documentElement;
    const observedBody = document.body;
    const initialPageUrl = document.location.href;
    const allowedPageTranslateRoot = manual && isPageTranslationOptedOut(pageRoot) ? pageRoot : undefined;
    const pageChanged = () => document.documentElement !== pageRoot || document.body !== observedBody || document.location.href !== initialPageUrl;
    let target: AutoTranslateTarget;
    try {
        target = await resolveAutoTranslationTargetAsync(scope, {
            signal: controller.signal,
            allowedPageTranslateRoot,
            beforeCollect: roots => {
                clearStaleBilingualTranslationMarkers();
                roots.forEach(root => clearStaleBilingualTranslationMarkers(root));
            }
        });
    } catch (error) {
        if (controller.signal.aborted) return;
        if (translationState.sessionVersion === sessionVersion) {
            setAutoTranslating(false);
            translationState.targetCollectionController = null;
            reportPageTranslation({ phase: 'failed', source });
        }
        console.error('自动翻译目标收集失败:', error);
        return;
    }
    if (controller.signal.aborted || translationState.sessionVersion !== sessionVersion) return;
    if (allowedPageTranslateRoot && pageChanged()) {
        restoreOriginalContent();
        autoTranslateEnglishPage(scope);
        return;
    }
    translationState.targetCollectionController = null;
    const { contentRoot, nodes, grabOptions } = target;
    const outstanding = new Map(nodes.map(node => [node, Symbol()] as const));
    const visibleTargets = new Set<Element>();
    const failedTargets = new Set<Element>();
    const isCurrentSession = () => translationState.isAutoTranslating && sessionVersion === translationState.sessionVersion;
    let rateLimitPaused = false;
    const updatePageStatus = () => {
        if (!isCurrentSession()) return;
        if (visibleTargets.size) reportPageTranslation({ phase: 'translated' });
        else if (rateLimitPaused) reportPageTranslation({ phase: 'failed', source, reason: 'rate-limit' });
        else if (outstanding.size) reportPageTranslation({ phase: 'pending', source });
        else if (failedTargets.size) reportPageTranslation({ phase: 'failed', source });
        else reportPageTranslation({
            phase: 'empty',
            source,
            reason: nodes.length ? 'no-output'
                : !allowedPageTranslateRoot && isPageTranslationOptedOut(pageRoot) ? 'page-opt-out' : 'no-targets'
        });
    };
    updatePageStatus();
    const settleTarget = (node: Element, ticket = outstanding.get(node)) => {
        if (outstanding.get(node) !== ticket) return;
        outstanding.delete(node);
        updatePageStatus();
    };
    const activeGrabOptions = grabOptions ?? {};
    translationState.shadowRoots = activeGrabOptions.scanContext?.openShadowRoots ?? new Set<ShadowRoot>();

    const diagnosticContext = {
        sessionId: createTranslationDiagnosticId('webpage'),
        scene: 'webpage' as const,
        startedAt: Date.now(),
        pageUrl: document.location.href,
    };

    const smartProfile = scope === 'smart'
        ? siteProfiles.find(profile => profile.domains.includes(getMainDomain(location.href)))
        : undefined;
    const ariaHiddenAncestor = smartProfile?.ariaHiddenAncestor;
    const checkedVisibilityTargets = new WeakSet<Element>();
    const observedTranslationNodes = new Set<Element>(nodes);

    const scheduleNavigationRestart = (): void => {
        if (!isCurrentSession() || translationState.navigationTimer !== null) return;
        translationState.navigationTimer = setTimeout(() => {
            translationState.navigationTimer = null;
            if (!isCurrentSession()) return;
            restoreOriginalContent();
            autoTranslateEnglishPage(scope);
        }, 150);
    };
    const translateAutoTarget = (
        node: Element,
        activeObserver?: IntersectionObserver,
        requestOptions: TranslationRequestOptions = { allowBatch: true, priority: 'high' }
    ): Promise<void> => {
        // 限流暂停期间保留观察，用户选择继续后再翻译。
        if (!isCurrentSession() || rateLimitPaused) return Promise.resolve();
        if (!(node instanceof HTMLElement)) {
            settleTarget(node);
            return Promise.resolve();
        }
        if (config.display !== styles.bilingualTranslation
            && hasExcludedTranslatableTextBoundary(document.body, node)) {
            activeObserver?.unobserve(node);
            settleTarget(node);
            return Promise.resolve();
        }

        // 去重
        if (node.hasAttribute(TRANSLATED_ATTR)) return Promise.resolve();

        const targetContext = {
            scope, contentRoot, mode: activeGrabOptions.siteCompatMode ?? 'smart', grabOptions: activeGrabOptions
        };
        const validatePagePermission = () => {
            if (!allowedPageTranslateRoot) return !isPageTranslationOptedOut(document.documentElement);
            if (pageChanged()) {
                scheduleNavigationRestart();
                return false;
            }
            const parent = getComposedParentElement(node);
            return node.isConnected && !node.isContentEditable
                && !isFullPageTargetProtected(node, allowedPageTranslateRoot, true)
                && !(parent && composedClosest(parent, `[${TRANSLATED_ATTR}="true"]`))
                && isVisibleForTranslation(node, { ...targetContext, grabOptions: undefined });
        };
        let validateTarget = validatePagePermission;
        // A queued site exception can become stale before an off-screen target
        // is translated. Recheck identity and protections on the live DOM.
        if (checkedVisibilityTargets.has(node)) {
            validateTarget = () => {
                const parent = ariaHiddenAncestor?.(node);
                if (!parent || parent !== node.parentElement || !node.isConnected || !validatePagePermission()) return false;
                const decision = decideTranslationTarget({ node, source: 'site-profile' }, {
                    ...targetContext, grabOptions: allowedPageTranslateRoot ? activeGrabOptions : undefined
                }, { ignoreOwnTranslationMarker: true });
                return decision.policy === 'allow' && decision.target === node;
            };
        }
        if (!validateTarget()) {
            activeObserver?.unobserve(node);
            observedTranslationNodes.delete(node);
            settleTarget(node);
            return Promise.resolve();
        }

        const initialTicket = Symbol();
        let currentTicket = initialTicket;
        outstanding.set(node, initialTicket);
        // 为节点分配唯一ID
        const nodeId = `fr-node-${translationState.nodeIdCounter++}`;
        node.setAttribute(TRANSLATED_ID_ATTR, nodeId);
        translationState.translatedHosts.add(node);
        ensureShadowTranslationStyles(node);

        // 保存原始内容
        originalContents.set(nodeId, captureTranslationAttempt(node, getTranslatableText(node)).sourceHTML);
        translationDisplayModes.set(
            nodeId,
            config.display === styles.bilingualTranslation ? 'bilingual' : 'single'
        );

        // 标记为已翻译
        node.setAttribute(TRANSLATED_ATTR, 'true');

        const translationOptions: TranslationRequestOptions = {
            ...requestOptions, validateTarget, allowedPageTranslateRoot, diagnostics: diagnosticContext,
            stopOnRateLimit: true,
            onRateLimited: pauseForRateLimit,
            onPageResult(result) {
                if (!isCurrentSession() || outstanding.get(node) !== currentTicket) return;
                if (result === 'failed') failedTargets.add(node);
                else {
                    failedTargets.delete(node);
                    visibleTargets.add(node);
                    updatePageStatus();
                }
            },
            retryPageTarget(retry) {
                if (!isCurrentSession()) return;
                resumeAfterRateLimit();
                failedTargets.delete(node);
                const ticket = Symbol();
                currentTicket = ticket;
                outstanding.set(node, ticket);
                updatePageStatus();
                void retry().finally(() => settleTarget(node, ticket));
            }
        };
        const translation = config.display === styles.bilingualTranslation
            ? handleBilingualTranslation(node, false, { ...translationOptions, removeExisting: false })
            : handleSingleTranslation(node, false, translationOptions);

        // 停止观察该节点
        activeObserver?.unobserve(node);
        return translation.finally(() => settleTarget(node, initialTicket));
    };

    // 创建观察器
    translationState.observer = new IntersectionObserver((entries, activeObserver) => {
        entries.forEach(entry => {
            if (entry.isIntersecting && isCurrentSession()) {
                void translateAutoTarget(entry.target, activeObserver, { allowBatch: true, priority: 'high' });
            }
        });
    }, {
        root: null,
        rootMargin: '400px',
        threshold: 0.1 // 只要进入近可视区域就开始翻译
    });

    // 开始观察所有节点，让首屏内容优先进入翻译队列；支持 batch 的服务仍可合并同一批可视节点。
    const observeAutoNode = (node: Element): void => {
        const parent = ariaHiddenAncestor?.(node);
        if (parent && parent === node.parentElement) checkedVisibilityTargets.add(node);
        translationState.observer?.observe(node);
    };
    nodes.forEach(observeAutoNode);

    let backgroundCursor = 0;
    let activeBackgroundAutoTranslations = 0;
    const takeNextBackgroundNode = (): Element | null => {
        while (backgroundCursor < nodes.length) {
            const node = nodes[backgroundCursor++];
            if (node instanceof HTMLElement && node.isConnected && !node.hasAttribute(TRANSLATED_ATTR)) {
                return node;
            }
            if (!node.isConnected || !(node instanceof HTMLElement)) settleTarget(node);
        }
        return null;
    };

    const scheduleBackgroundTranslation = (delay = BACKGROUND_TRANSLATION_INTERVAL): void => {
        if (!isCurrentSession() || rateLimitPaused || translationState.backgroundTimer !== null) return;
        translationState.backgroundTimer = setTimeout(runBackgroundTranslation, delay);
    };

    const runBackgroundTranslation = (): void => {
        if (!isCurrentSession()) return;
        translationState.backgroundTimer = null;

        while (!rateLimitPaused && activeBackgroundAutoTranslations < getBackgroundTranslationSlotLimit()) {
            const node = takeNextBackgroundNode();
            if (!node) return;

            activeBackgroundAutoTranslations++;
            void translateAutoTarget(node, translationState.observer ?? undefined, {
                allowBatch: true,
                priority: 'background'
            }).finally(() => {
                activeBackgroundAutoTranslations--;
                if (isCurrentSession()) {
                    scheduleBackgroundTranslation();
                }
            });
        }
    };

    function pauseForRateLimit(error: unknown): void {
        if (!isCurrentSession() || rateLimitPaused) return;
        rateLimitPaused = true;
        updatePageStatus();
        showRateLimitNotice({ retryAfterSeconds: resolveRetryAfterSeconds(error) }, resumeAfterRateLimit);
    }

    // 已有译文保留，只重新安排还没有翻译的段落。
    function resumeAfterRateLimit(): void {
        if (!isCurrentSession() || !rateLimitPaused) return;
        rateLimitPaused = false;
        clearRateLimitStop();
        hideRateLimitNotice();
        nodes.forEach(node => {
            if (!node.isConnected || node.hasAttribute(TRANSLATED_ATTR)) return;
            if (!outstanding.has(node)) outstanding.set(node, Symbol());
            // 重新观察才会再次收到已在可视区内的通知。
            translationState.observer?.unobserve(node);
            observeAutoNode(node);
        });
        backgroundCursor = 0;
        updatePageStatus();
        scheduleBackgroundTranslation();
    }

    scheduleBackgroundTranslation(BACKGROUND_TRANSLATION_START_DELAY);

    const smartInlineLinks = getSmartInlineLinkPolicy(scope);
    const inlineLinkAttributes = ['href', 'target', 'rel'];
    const observeTranslationNodes = (newNodes: Element[]) => {
        if (!isCurrentSession()) return;
        newNodes.forEach(node => {
            if (!observedTranslationNodes.has(node)) {
                observedTranslationNodes.add(node);
                nodes.push(node);
                outstanding.set(node, Symbol());
                updatePageStatus();
            }
            observeAutoNode(node);
        });
        if (newNodes.length > 0) scheduleBackgroundTranslation();
    };

    const refreshTranslatedHost = (host: HTMLElement): void => {
        const nodeId = host.getAttribute(TRANSLATED_ID_ATTR);
        if (!nodeId) return;
        if (translationDisplayModes.get(nodeId) === 'single') restoreTranslationOnly(host);
        restoreBilingualLayout(host);
        queryOwnedElements(host, `.${BILINGUAL_CONTENT_CLASS}`).forEach(element => element.remove());
        queryOwnedElements(host, ACTIVE_TRANSLATION_STATUS_SELECTOR).forEach(element => element.remove());
        clearTranslationHostMarkers(host);
        visibleTargets.delete(host);
        failedTargets.delete(host);
        if (isCurrentSession() && host.isConnected) {
            outstanding.set(host, Symbol());
            translationState.observer?.observe(host);
        } else outstanding.delete(host);
        updatePageStatus();
    };

    const getOwnedHosts = (root: Element): HTMLElement[] => [root, ...Array.from(root.querySelectorAll(`[${TRANSLATED_ID_ATTR}]`))]
        .filter((node): node is HTMLElement => node instanceof HTMLElement && node.hasAttribute(TRANSLATED_ID_ATTR));
    const forgetDetachedHosts = (root: Element): void => {
        getOwnedHosts(root).filter(host => !host.isConnected).forEach(host => {
            refreshTranslatedHost(host);
            translationState.observer?.unobserve(host);
            observedTranslationNodes.delete(host);
            const index = nodes.indexOf(host);
            if (index >= 0) {
                nodes.splice(index, 1);
                if (index < backgroundCursor) backgroundCursor--;
            }
        });
    };
    const refreshReusedHosts = (root: Element): void => {
        if (root.matches(`.${BILINGUAL_CONTENT_CLASS}, .${BILINGUAL_ORIGINAL_CLASS}, ${ACTIVE_TRANSLATION_STATUS_SELECTOR}`)) return;
        getOwnedHosts(root).forEach(host => {
            const nodeId = host.getAttribute(TRANSLATED_ID_ATTR)!;
            const changed = hasTranslationOnlyRecord(host)
                ? hasTranslationOnlySourceChanged(host)
                : originalContents.has(nodeId) && originalContents.get(nodeId) !== captureTranslationAttempt(host, '').sourceHTML;
            if (changed) refreshTranslatedHost(host);
        });
    };

    const handleTranslatedHostMutation = (mutation: MutationRecord): boolean => {
        const targetElement = mutation.target instanceof Element
            ? mutation.target
            : getComposedParentElement(mutation.target);
        if (!targetElement) return false;
        if (composedClosest(targetElement, `.${BILINGUAL_CONTENT_CLASS}, ${ACTIVE_TRANSLATION_STATUS_SELECTOR}`)) return true;

        let host: HTMLElement | null = targetElement instanceof HTMLElement ? targetElement : null;
        while (host && !host.hasAttribute(TRANSLATED_ATTR)) {
            const parent = getComposedParentElement(host);
            host = parent instanceof HTMLElement ? parent : null;
        }
        if (!host) return false;
        const nodeId = host.getAttribute(TRANSLATED_ID_ATTR);
        if (!nodeId) return true;
        if (smartInlineLinks && mutation.type === 'attributes' && targetElement.matches('a')
            && inlineLinkAttributes.includes(mutation.attributeName ?? '')) {
            refreshTranslatedHost(host);
            return true;
        }
        if (mutation.type === 'attributes' && ['translate', 'contenteditable'].includes(mutation.attributeName ?? '')) {
            refreshTranslatedHost(host);
            return true;
        }
        if (translationDisplayModes.get(nodeId) === 'single') {
            const websiteChildChange = mutation.type === 'childList'
                && [...Array.from(mutation.addedNodes), ...Array.from(mutation.removedNodes)]
                    .some(node => !(node instanceof Element && node.matches(ACTIVE_TRANSLATION_STATUS_SELECTOR)));
            if (hasTranslationOnlyRecord(host) && (hasTranslationOnlySourceChanged(host) || websiteChildChange)) {
                refreshTranslatedHost(host);
            }
            return true;
        }
        if (isOriginalWrappingMutation(mutation)) return true;

        if (mutation.type === 'characterData') {
            refreshTranslatedHost(host);
            return true;
        }

        if (mutation.type === 'childList') {
            const addedNodes = Array.from(mutation.addedNodes);
            const removedNodes = Array.from(mutation.removedNodes);
            const isOwnedBilingualInsertion = (node: Node) => node instanceof Element
                && node.matches(`.${BILINGUAL_CONTENT_CLASS}`);
            const isOwnedStatusInsertion = (node: Node) => node instanceof Element
                && node.matches(ACTIVE_TRANSLATION_STATUS_SELECTOR);
            const isOwnedInsertion = (node: Node) => isOwnedBilingualInsertion(node) || isOwnedStatusInsertion(node);
            const addedWebsiteContent = addedNodes.some(node => !isOwnedInsertion(node));
            const removedWebsiteContent = removedNodes.some(node => !isOwnedInsertion(node));
            // 加载提示的挂载/卸载是我们自己的正常生命周期，不能因此重译；只有译文节点本身被移除才需要修复。
            const removedTranslation = removedNodes.some(isOwnedBilingualInsertion);
            if (addedWebsiteContent || removedWebsiteContent || removedTranslation) {
                refreshTranslatedHost(host);
            }
            return true;
        }

        // class / hidden / aria-* 变化只影响扫描可见性；不代表原文已经变化。
        return true;
    };

    // 每批只处理固定数量，但保留剩余项继续调度，避免高频页面既阻塞主线程又永久漏掉正文。
    const MAX_MUTATION_ROOTS_PER_FLUSH = 32;
    const pendingMutationRoots = new Set<Element>();
    const styleVisibilityState = new WeakMap<Element, boolean>();
    let dynamicScanRunning = false;
    let primaryHeadingCheckPending = false;
    let primaryHeadingCount = scope === 'smart' ? document.querySelectorAll(PRIMARY_HEADING_SELECTOR).length : 0;

    const mutationOptions: MutationObserverInit = {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
            ...DYNAMIC_MUTATION_ATTRIBUTES,
            ...(smartInlineLinks ? inlineLinkAttributes : []),
            ...(smartProfile?.smartMutationAttributes ?? [])
        ],
        characterData: true
    };

    const scheduleDynamicScan = (delay = 150): void => {
        if (translationState.dynamicScanTimer !== null || dynamicScanRunning) return;
        translationState.dynamicScanTimer = window.setTimeout(() => void flushDynamicScans(), delay);
    };

    const observeRegisteredShadowRoots = (): void => {
        for (const root of translationState.shadowRoots) {
            if (!root.host.isConnected || translationState.observedShadowRoots.has(root)) continue;
            translationState.mutationObserver?.observe(root, mutationOptions);
            if (translationState.slotChangeHandler) {
                root.addEventListener('slotchange', translationState.slotChangeHandler, true);
            }
            translationState.observedShadowRoots.add(root);
        }
    };

    const pruneDisconnectedShadowRoots = (): void => {
        const disconnected = Array.from(translationState.shadowRoots).filter(root => !root.host.isConnected);
        if (disconnected.length === 0) return;
        disconnected.forEach(root => {
            root.removeEventListener('slotchange', translationState.slotChangeHandler!, true);
            Array.from(translationState.translatedHosts)
                .filter(host => !host.isConnected && host.getRootNode() === root)
                .forEach(refreshTranslatedHost);
            removeShadowTranslationStyle(root);
            translationState.shadowRoots.delete(root);
            translationState.observedShadowRoots.delete(root);
        });
        translationState.mutationObserver?.disconnect();
        translationState.mutationObserver?.observe(document.body, mutationOptions);
        translationState.observedShadowRoots.clear();
        observeRegisteredShadowRoots();
    };

    // 真正昂贵的作用域判定（invalidateScanCache / getDynamicTranslationScanRoot / 作用域回溯）全部推迟到防抖
    // flush 中执行，并对处理数量封顶。否则会在 MutationObserver 回调里逐条同步执行 querySelectorAll('*') 与
    // closest() 选择器链——在高频 DOM 变更的页面上这会让主线程持续 100% 卡死。
    async function flushDynamicScans(): Promise<void> {
        if (!isCurrentSession()) return;
        translationState.dynamicScanTimer = null;
        dynamicScanRunning = true;
        if (primaryHeadingCheckPending) {
            primaryHeadingCheckPending = false;
            const count = document.querySelectorAll(PRIMARY_HEADING_SELECTOR).length;
            if (count !== primaryHeadingCount) {
                primaryHeadingCount = count;
                enqueueUntranslatedPrimaryHeadings();
            }
        }
        const roots = Array.from(pendingMutationRoots).slice(0, MAX_MUTATION_ROOTS_PER_FLUSH);
        roots.forEach(root => pendingMutationRoots.delete(root));

        const scanRoots = new Set<Element>();
        let sliceStarted = performance.now();
        for (const root of roots) {
            invalidateScanCache(activeGrabOptions.scanContext, root);
            if (isManagedTranslationNode(root)) continue;
            const scanRoot = getDynamicTranslationScanRoot(root, contentRoot, scope, activeGrabOptions);
            if (!scanRoot) continue;
            if (!isDynamicInTranslationScope(scanRoot, contentRoot, scope, activeGrabOptions)) continue;
            scanRoots.add(scanRoot);
            if (performance.now() - sliceStarted >= 4) {
                await new Promise<void>(resolve => setTimeout(resolve, 0));
                if (!isCurrentSession()) {
                    dynamicScanRunning = false;
                    return;
                }
                sliceStarted = performance.now();
            }
        }

        for (const scanRoot of scanRoots) {
            observeTranslationNodes(
                collectDynamicTranslationNodes(scanRoot, contentRoot, scope, activeGrabOptions)
            );
            if (performance.now() - sliceStarted >= 4) {
                await new Promise<void>(resolve => setTimeout(resolve, 0));
                if (!isCurrentSession()) {
                    dynamicScanRunning = false;
                    return;
                }
                sliceStarted = performance.now();
            }
        }
        discoverScanShadowRoots(activeGrabOptions.scanContext, document.body);
        observeRegisteredShadowRoots();
        pruneDisconnectedShadowRoots();
        dynamicScanRunning = false;
        if (pendingMutationRoots.size > 0) scheduleDynamicScan(0);
    }

    // 回调里只做最廉价的过滤与收集：跳过自身注入的受管节点，其余加入待处理集合并触发防抖。
    const enqueueMutationRoot = (root: Element): void => {
        if (isManagedTranslationNode(root)) return;
        if (Array.from(pendingMutationRoots).some(existing => composedContains(existing, root))) return;
        for (const existing of pendingMutationRoots) {
            if (composedContains(root, existing)) pendingMutationRoots.delete(existing);
        }
        pendingMutationRoots.add(root);
        scheduleDynamicScan();
    };

    const enqueueUntranslatedPrimaryHeadings = (): void => {
        if (scope !== 'smart') return;
        document.querySelectorAll(PRIMARY_HEADING_SELECTOR).forEach(heading => {
            if (composedClosest(heading, `[${TRANSLATED_ATTR}="true"]`) || (heading instanceof HTMLElement && hasTranslationOnlyRecord(heading))) return;
            enqueueMutationRoot(heading);
        });
    };

    // 创建 MutationObserver 监听 DOM 变化
    translationState.mutationObserver = new MutationObserver((mutations) => {
        if (!isCurrentSession()) return;
        if (pageChanged() || !contentRoot.isConnected) {
            scheduleNavigationRestart();
            return;
        }

        for (const mutation of mutations) {
            if (mutation.type === 'childList') {
                mutation.removedNodes?.forEach(node => { if (node instanceof Element) forgetDetachedHosts(node); });
                mutation.addedNodes?.forEach(node => { if (node instanceof Element) refreshReusedHosts(node); });
            }
            if (handleTranslatedHostMutation(mutation)) continue;

            if (scope === 'smart' && (mutation.type === 'childList'
                || mutation.type === 'attributes' && ['role', 'aria-level'].includes(mutation.attributeName ?? ''))) {
                primaryHeadingCheckPending = true;
            }

            if (mutation.type === 'childList') {
                mutation.addedNodes.forEach(node => {
                    if (node instanceof Element) {
                        enqueueMutationRoot(node);
                    } else {
                        const parent = getComposedParentElement(node) ?? getComposedParentElement(mutation.target);
                        if (parent) enqueueMutationRoot(parent);
                    }
                });
                if ((mutation.removedNodes?.length ?? 0) > 0) {
                    const parent = mutation.target instanceof Element
                        ? mutation.target
                        : getComposedParentElement(mutation.target);
                    if (parent) enqueueMutationRoot(parent);
                }
                continue;
            }

            if (mutation.type === 'attributes' && mutation.target instanceof Element) {
                if (mutation.attributeName === 'style') {
                    const visible = isElementVisible(mutation.target, ariaHiddenAncestor?.(mutation.target));
                    const previous = styleVisibilityState.get(mutation.target);
                    styleVisibilityState.set(mutation.target, visible);
                    if (previous !== undefined && previous === visible) continue;
                }
                enqueueMutationRoot(mutation.target);
                continue;
            }

            if (mutation.type === 'characterData') {
                const parent = getComposedParentElement(mutation.target);
                if (parent) enqueueMutationRoot(parent);
            }
        }
    });

    // 监听整个 body 的变化
    translationState.mutationObserver.observe(document.body, mutationOptions);
    translationState.slotChangeHandler = event => {
        const slot = event.target;
        if (!(slot instanceof HTMLSlotElement)) return;
        const root = slot.getRootNode();
        enqueueMutationRoot(root instanceof ShadowRoot ? root.host : slot);
    };
    observeRegisteredShadowRoots();

    // Only title text is observed recursively. Other head changes cannot trigger a reading scan.
    let observedHead = document.head;
    let observedTitleElement: Element | null = null;
    let observedTitleText = document.title;
    const checkTitleText = (): void => {
        if (!isCurrentSession() || document.title === observedTitleText) return;
        observedTitleText = document.title;
        enqueueUntranslatedPrimaryHeadings();
    };
    translationState.titleMutationObserver = new MutationObserver(checkTitleText);
    const bindTitleElement = (): void => {
        const title = document.head?.querySelector('title') ?? null;
        if (title === observedTitleElement) return;
        translationState.titleMutationObserver?.disconnect();
        observedTitleElement = title;
        if (title && scope === 'smart') translationState.titleMutationObserver?.observe(title, { childList: true, subtree: true, characterData: true });
    };
    // Root/head direct children detect body/head/title replacements without watching other head subtrees.
    const rootObserverOptions = { childList: true, ...(allowedPageTranslateRoot ? {} : { attributeFilter: ['translate'] }) };
    const rootOptedOutAtScan = isPageTranslationOptedOut(pageRoot);
    translationState.rootMutationObserver = new MutationObserver(() => {
        if (!isCurrentSession()) return;
        if (pageChanged() || !contentRoot.isConnected
            || (!allowedPageTranslateRoot && rootOptedOutAtScan !== isPageTranslationOptedOut(pageRoot))) {
            scheduleNavigationRestart();
            return;
        }
        if (scope !== 'smart') return;
        if (observedHead !== document.head) {
            translationState.rootMutationObserver?.disconnect();
            translationState.rootMutationObserver?.observe(document.documentElement, rootObserverOptions);
            observedHead = document.head;
            if (observedHead) translationState.rootMutationObserver?.observe(observedHead, { childList: true });
        }
        bindTitleElement();
        checkTitleText();
    });
    translationState.rootMutationObserver.observe(document.documentElement, rootObserverOptions);
    if (scope === 'smart' && observedHead) translationState.rootMutationObserver.observe(observedHead, { childList: true });
    bindTitleElement();
}

// 处理鼠标悬停翻译的主函数
export function handleTranslation(mouseX: number, mouseY: number, delayTime: number = 0) {
    // 检查配置
    if (!checkConfig()) return;

    clearHoverTimer();
    translationState.hoverTimer = setTimeout(() => {

        // 只在手动悬停翻译注入副作用回调；smart/full 自动扫描只能收集目标，不能在识文阶段触发翻译。
        const directTextRunWrappers = new Set<Element>();
        const cleanupProbeWrappers = (keep?: Element) => {
            cleanupDirectTextTargets(directTextRunWrappers, keep ? [keep] : []);
        };
        let node = grabNode(document.elementFromPoint(mouseX, mouseY), {
            manualSelection: true,
            translateFirstLineText,
            translateButtonText: handleBtnTranslation,
            directTextRunWrapperCollector: directTextRunWrappers
        });
        if (!(node instanceof HTMLElement)) {
            cleanupProbeWrappers();
            return;
        }

        // 判断是否跳过节点
        if (skipNode(node)) {
            cleanupProbeWrappers();
            return;
        }

        if (!shouldStartTranslation(node)) {
            cleanupProbeWrappers();
            return;
        }

        // 防抖
        let nodeOuterHTML = node.outerHTML;
        if (translationState.htmlSet.has(nodeOuterHTML)) {
            cleanupProbeWrappers();
            return;
        }
        translationState.htmlSet.add(nodeOuterHTML);

        // 根据翻译模式进行翻译
        if (config.display === styles.bilingualTranslation) {
            handleBilingualTranslation(node, delayTime > 0);  // 根据 delayTime 可判断是否为滑动翻译
        } else {
            handleSingleTranslation(node, delayTime > 0);
        }
    }, delayTime);
}

// 双语翻译
export function handleBilingualTranslation(
    node: HTMLElement,
    slide: boolean,
    options: BilingualTranslationOptions = {}
): Promise<void> {
    let nodeOuterHTML = node.outerHTML;
    const originText = getTranslatableText(node);
    const attempt = captureTranslationAttempt(node, originText, options.validateTarget);
    // 如果已经翻译过，250ms 后删除翻译结果
    let bilingualNode = findOwnedClassName(node, BILINGUAL_WRAPPER_CLASS);
    if (bilingualNode) {
        if (options.removeExisting === false) {
            translationState.htmlSet.delete(nodeOuterHTML);
            return Promise.resolve();
        }
        if (slide) {
            translationState.htmlSet.delete(nodeOuterHTML);
            return Promise.resolve();
        }
        let spinner = insertLoadingSpinner(bilingualNode as HTMLElement, true);
        return new Promise(resolve => setTimeout(() => {
            spinner.remove();
            const content = findOwnedClassName(bilingualNode, BILINGUAL_CONTENT_CLASS);
            content?.remove();
            restoreBilingualLayout(bilingualNode);
            bilingualNode.classList.remove(BILINGUAL_WRAPPER_CLASS);
            translationState.htmlSet.delete(nodeOuterHTML);
            resolve();
        }, 250));
    }

    // 检查是否有缓存
    // Structured translations use their own cache through translateText.
    const inlineLinks = getSmartInlineLinkResolver(node, getCurrentTranslationScope());
    const cached = inlineLinks || shouldPreserveBilingualParagraphs(node) || options.allowedPageTranslateRoot
        ? null : cache.localGet(originText, config.to, getWebpagePromptContext(node));
    if (cached) {
        let spinner = insertLoadingSpinner(node, true);
        return new Promise(resolve => setTimeout(() => {
            spinner.remove();
            translationState.htmlSet.delete(nodeOuterHTML);
            if (!isTranslationAttemptCurrent(node, attempt)) {
                discardStaleTranslationAttempt(node, nodeOuterHTML, attempt);
                resolve();
                return;
            }
            if (bilingualAppendChild(node, cached)) options.onPageResult?.('visible');
            resolve();
        }, 250));
    }

    // 翻译
    return bilingualTranslate(node, nodeOuterHTML, options);
}

// 单语翻译
export function handleSingleTranslation(node: HTMLElement, slide: boolean, options: TranslationRequestOptions = {}): Promise<void> {
    const nodeOuterHTML = node.outerHTML;
    if (hasTranslationOnlyRecord(node)) {
        if (slide) {
            translationState.htmlSet.delete(nodeOuterHTML);
            return Promise.resolve();
        }

        const spinner = insertLoadingSpinner(node, true);
        const sessionVersion = translationState.sessionVersion;
        return new Promise(resolve => setTimeout(() => {
            spinner.remove();
            if (sessionVersion === translationState.sessionVersion) {
                restoreTranslationOnly(node);
                clearTranslationHostMarkers(node);
            }
            translationState.htmlSet.delete(nodeOuterHTML);
            resolve();
        }, 250));
    }

    return singleTranslate(node, options);
}


function isManualPageExcludedText(element: Element): boolean {
    return isFullPageExcludedText(element) || isElementSelfHidden(element);
}

function getPageTargetRetry(
    node: HTMLElement,
    attempt: TranslationAttemptSnapshot,
    options: TranslationRequestOptions,
    translate: () => Promise<void>,
): (() => void) | undefined {
    const retry = options.retryPageTarget;
    if (!retry) return undefined;
    return () => {
        if (isTranslationAttemptCurrent(node, attempt)) retry(translate);
    };
}

function bilingualTranslate(node: HTMLElement, nodeOuterHTML: string, options: TranslationRequestOptions = {}): Promise<void> {
    const { validateTarget, onPageResult, onRateLimited, allowedPageTranslateRoot, retryPageTarget: _retryPageTarget, ...translateOptions } = options;
    const preserveParagraphs = shouldPreserveBilingualParagraphs(node);
    const excludeElement = allowedPageTranslateRoot || preserveParagraphs ? isManualPageExcludedText : undefined;
    const full = isFullPageTranslation();
    const protectedInlineOrigin = getTranslatableTextWithProtectedInline(node, excludeElement ?? (full ? isFullPageExcludedText : undefined));
    const plainOrigin = excludeElement
        ? protectedInlineOrigin.text.replace(/__ONLY_TRANSLATE_INLINE_\d+_[a-z0-9]+__/g, '')
        : getTranslatableText(node);
    const attempt = captureTranslationAttempt(node, getTranslatableText(node), validateTarget);
    const inlineLinks = getSmartInlineLinkResolver(node, getCurrentTranslationScope());
    const structured = inlineLinks || preserveParagraphs
        ? prepareInlineLinkTranslation(node, inlineLinks, excludeElement, preserveParagraphs)
        : undefined;
    const request = structured ? encodeInlineLinkRequest(structured, preserveParagraphs) : undefined;
    // HN source text can contain a literal numbered marker. Use the plain request in that case.
    const structuredRequest = preserveParagraphs && !request?.text ? undefined : request;
    const origin = structuredRequest?.text ?? (excludeElement || full || protectedInlineOrigin.protectedInlines.length ? protectedInlineOrigin.text : plainOrigin);
    const direction = getWebpageTranslationDirection(plainOrigin);
    if (!direction.shouldTranslate) {
        clearUnfinishedAutoTranslation(node);
        return Promise.resolve();
    }

    if (!origin?.trim()) {
        clearUnfinishedAutoTranslation(node);
        return Promise.resolve();
    }
    let spinner = insertLoadingSpinner(node);
    
    // 使用队列管理的翻译API
    const promptContext = getWebpagePromptContext(node);
    const requestOptions = full || structuredRequest
        ? { ...translateOptions, sourceLangHint: direction.sourceLang, targetLangHint: direction.targetLang }
        : translateOptions;
    return translateText(origin, promptContext, requestOptions)
        .then(async (text: string) => {
            spinner.remove();
            translationState.htmlSet.delete(nodeOuterHTML);
            if (!isTranslationAttemptCurrent(node, attempt)) {
                discardStaleTranslationAttempt(node, nodeOuterHTML, attempt);
                return;
            }
            if (normalizeTranslationSource(text) === normalizeTranslationSource(origin)) return;
            if (structured && structuredRequest) {
                let decoded = structuredRequest.decode(text);
                let content = decoded === null ? null : renderInlineLinkTranslation(structured, decoded);
                if (!content) {
                    cache.localRemove(origin, direction.targetLang, promptContext);
                    const retryPrepared = withTranslationOnlyLineSeparators(structured);
                    const retryRequest = encodeInlineLinkRequest(retryPrepared, preserveParagraphs);
                    text = await translateText(retryRequest.text, promptContext, { ...requestOptions, useCache: false });
                    if (!isTranslationAttemptCurrent(node, attempt)) {
                        discardStaleTranslationAttempt(node, nodeOuterHTML, attempt);
                        return;
                    }
                    if (normalizeTranslationSource(text) === normalizeTranslationSource(retryRequest.text)) return;
                    decoded = retryRequest.decode(text);
                    content = decoded === null ? null : renderInlineLinkTranslation(retryPrepared, decoded);
                    if (!content) cache.localRemove(retryRequest.text, direction.targetLang, promptContext);
                }
                if (!content) throw new Error(t('runtime.translationOnlyApplyFailed'));
                if (bilingualAppendChild(node, content, allowedPageTranslateRoot)) notifyDiagnosticVisible(options);
                return;
            }
            const content = renderTextWithProtectedInline(text, protectedInlineOrigin.protectedInlines);
            if (content) {
                if (bilingualAppendChild(node, content, allowedPageTranslateRoot)) notifyDiagnosticVisible(options);
                return;
            }

            if (protectedInlineOrigin.protectedInlines.length) {
                const fallbackOrigin = full ? protectedInlineOrigin.text.replace(/__ONLY_TRANSLATE_INLINE_\d+_[a-z0-9]+__/g, '') : plainOrigin;
                if (!fallbackOrigin.trim()) return;
                text = await translateText(fallbackOrigin, promptContext, requestOptions);
                if (!isTranslationAttemptCurrent(node, attempt)) {
                    discardStaleTranslationAttempt(node, nodeOuterHTML, attempt);
                    return;
                }
                if (normalizeTranslationSource(text) === normalizeTranslationSource(fallbackOrigin)) return;
            }
            if (bilingualAppendChild(node, text, allowedPageTranslateRoot)) notifyDiagnosticVisible(options);
        })
        .catch((error: Error) => {
            spinner.remove();
            if (!isTranslationAttemptCurrent(node, attempt)) {
                discardStaleTranslationAttempt(node, nodeOuterHTML, attempt);
                return;
            }
            if (stopForInvalidatedExtensionContext(error, node)) return;
            if (isTranslationCancelledError(error)) {
                translationState.htmlSet.delete(nodeOuterHTML);
                clearUnfinishedAutoTranslation(node);
                return;
            }
            if (onRateLimited && isRateLimitError(error)) {
                translationState.htmlSet.delete(nodeOuterHTML);
                clearUnfinishedAutoTranslation(node);
                onRateLimited(error);
                return;
            }
            insertFailedTip(node, error.toString() || "翻译失败", spinner,
                getPageTargetRetry(node, attempt, options, () => handleBilingualTranslation(node, false, options)));
            onPageResult?.('failed');
        });
}

export function singleTranslate(node: HTMLElement, options: TranslationRequestOptions = {}): Promise<void> {
    const nodeOuterHTML = node.outerHTML;
    const plainOrigin = getTranslatableText(node);
    const { validateTarget, onPageResult, onRateLimited, allowedPageTranslateRoot, retryPageTarget: _retryPageTarget, ...translateOptions } = options;
    const attempt = captureTranslationAttempt(node, plainOrigin, validateTarget);
    const inlineLinks = getSmartInlineLinkResolver(node, getCurrentTranslationScope());
    const prepared = prepareTranslationOnly(node, inlineLinks || allowedPageTranslateRoot
        ? element => (Boolean(allowedPageTranslateRoot) && isManualPageExcludedText(element))
            || Boolean(inlineLinks && preserveInlineLink(element, inlineLinks))
        : undefined);
    const linkedRequest = inlineLinks ? encodeInlineLinkRequest(prepared) : undefined;
    const requestText = linkedRequest?.text ?? prepared.text;
    const eligibleText = allowedPageTranslateRoot
        ? prepared.parts.map(part => 'original' in part ? part.original : '').join('')
        : plainOrigin;
    const direction = getWebpageTranslationDirection(eligibleText);
    if (!requestText.trim() || !direction.shouldTranslate) {
        translationState.htmlSet.delete(nodeOuterHTML);
        clearUnfinishedAutoTranslation(node);
        return Promise.resolve();
    }

    const spinner = insertLoadingSpinner(node);
    const promptContext = getWebpagePromptContext(node);
    const requestOptions = {
        ...translateOptions,
        sourceLangHint: direction.sourceLang,
        targetLangHint: direction.targetLang,
    };
    return translateText(requestText, promptContext, requestOptions)
        .then(async (response: string) => {
            spinner.remove();
            translationState.htmlSet.delete(nodeOuterHTML);
            if (!isTranslationAttemptCurrent(node, attempt) || !isPreparedTranslationOnlyCurrent(prepared)) {
                discardStaleTranslationAttempt(node, nodeOuterHTML, attempt);
                return;
            }
            if (!response || response === requestText) return;
            const text = linkedRequest ? linkedRequest.decode(response) : response;
            let applied = text !== null && applyTranslationOnly(prepared, text);
            if (!applied) {
                cache.localRemove(requestText, direction.targetLang, promptContext);
                // 只对有结构边界的异常响应重试一次；沿用原快照，不能重新接受网站的新 DOM。
                if (prepared.separators.length) {
                    const retryPrepared = withTranslationOnlyLineSeparators(prepared);
                    const retryRequest = inlineLinks ? encodeInlineLinkRequest(retryPrepared) : undefined;
                    const retryOrigin = retryRequest?.text ?? retryPrepared.text;
                    const retrySpinner = insertLoadingSpinner(node);
                    let retryText: string;
                    try {
                        retryText = await translateText(retryOrigin, promptContext, inlineLinks ? { ...requestOptions, useCache: false } : requestOptions);
                    } finally {
                        retrySpinner.remove();
                    }
                    if (!isTranslationAttemptCurrent(node, attempt) || !isPreparedTranslationOnlyCurrent(prepared)) {
                        discardStaleTranslationAttempt(node, nodeOuterHTML, attempt);
                        return;
                    }
                    const decoded = retryRequest ? retryRequest.decode(retryText) : retryText;
                    applied = Boolean(decoded && decoded !== retryPrepared.text && applyTranslationOnly(retryPrepared, decoded));
                    if (!applied) cache.localRemove(retryOrigin, direction.targetLang, promptContext);
                }
                if (!applied) throw new Error(t('runtime.translationOnlyApplyFailed'));
            }
            node.setAttribute(TRANSLATED_ATTR, 'true');
            if (hasVisibleTranslationOnlyChange(node)) notifyDiagnosticVisible(options);
        })
        .catch((error: Error) => {
            spinner.remove();
            if (!isTranslationAttemptCurrent(node, attempt) || !isPreparedTranslationOnlyCurrent(prepared)) {
                discardStaleTranslationAttempt(node, nodeOuterHTML, attempt);
                return;
            }
            if (stopForInvalidatedExtensionContext(error, node)) return;
            if (isTranslationCancelledError(error)) {
                translationState.htmlSet.delete(nodeOuterHTML);
                clearUnfinishedAutoTranslation(node);
                return;
            }
            if (onRateLimited && isRateLimitError(error)) {
                translationState.htmlSet.delete(nodeOuterHTML);
                clearUnfinishedAutoTranslation(node);
                onRateLimited(error);
                return;
            }
            insertFailedTip(node, error.toString() || "翻译失败", spinner,
                getPageTargetRetry(node, attempt, options, () => handleSingleTranslation(node, false, options)));
            onPageResult?.('failed');
        });
}

function isFullPageTranslation(): boolean {
    return getCurrentTranslationScope() === 'full';
}

function getCurrentTranslationScope(): string | null {
    return translationState.isAutoTranslating ? translationState.activeScope : config.translationScope;
}

function getWebpageTranslationDirection(text: string) {
    const direction = resolveTranslationDirection(text);
    // 紧凑拉丁字母标签缺少语言证据；自动源语言交给服务判断，不把短词误判当作跳过依据。
    if (isFullPageTranslation() && !config.bidirectionalTranslation
        && text.trim().length < 20 && /[A-Za-z]/.test(text)) {
        const sourceLang = config.from && config.from !== 'auto' ? config.from : 'auto';
        return { sourceLang, targetLang: config.to, shouldTranslate: sourceLang !== config.to };
    }
    return direction;
}


export const handleBtnTranslation = throttle((node: HTMLElement) => {
    let origin = node.innerText;
    const promptContext = getHoverPromptContext(node);
    let rs = cache.localGet(origin, config.to, promptContext);
    if (rs) {
        node.innerText = rs;
        return;
    }

    const diagnostics = {
        sessionId: createTranslationDiagnosticId('hover'),
        scene: 'hover' as const,
        startedAt: Date.now(),
        pageUrl: document.location.href,
    };
    translateText(origin, promptContext, { diagnostics })
        .then((text: string) => {
            if (!text || text === origin) return;
            cache.localSetDual(origin, text, config.to, promptContext);
            node.innerText = text;
            notifyDiagnosticVisible({ diagnostics });
        }).catch((error: unknown) => {
            if (isTranslationCancelledError(error)) return;
            console.error('调用失败:', error);
        })
}, 250)


function bilingualAppendChild(node: HTMLElement, text: string | Node, allowedPageTranslateRoot?: Element): boolean {
    // 只折叠空白用于比较，保留大小写和标点差异；行内占位符已在调用前还原。
    const source = getTranslatableText(node).replace(/\s+/g, ' ').trim();
    const translation = (typeof text === 'string' ? text : getTranslatableText(text)).replace(/\s+/g, ' ').trim();
    // 自动目标保留本轮已处理标记，避免没有插入译文时被动态扫描反复请求。
    if (!translation || translation === source) return false;
    return appendTranslationContent(node, text, allowedPageTranslateRoot);
}

function appendTranslationContent(
    node: HTMLElement,
    text: string | Node,
    allowedPageTranslateRoot?: Element,
): boolean {
    if (findOwnedClassName(node, BILINGUAL_CONTENT_CLASS)) return false;

    node.classList.add(BILINGUAL_WRAPPER_CLASS);
    const preferredTarget = resolveBilingualControlTarget(getBilingualAppendTarget(node));
    const initialTarget = allowedPageTranslateRoot
        && (isFullPageTargetProtected(preferredTarget, allowedPageTranslateRoot, true) || !isElementVisible(preferredTarget))
        ? node : preferredTarget;
    const compact = isCompactTranslationTarget(initialTarget);
    const appendTarget = compact ? prepareCompactBilingualTarget(node, initialTarget) : initialTarget;
    const insertionNode = document.createElement('span');
    insertionNode.classList.add(BILINGUAL_CONTENT_CLASS);
    const translationNode = document.createElement('span');
    translationNode.classList.add(BILINGUAL_TEXT_CLASS);
    // find the style
    const style = options.styles.find(s => s.value === config.style && !s.disabled);
    if (style?.class) {
        translationNode.classList.add(style.class);
    }
    translationNode.append(text);
    const clipped = !compact && prepareBilingualClipping(appendTarget, insertionNode, translationNode, node);
    const layout = resolveBilingualInsertionLayout(appendTarget);
    if (!compact && !clipped && (layout === 'normal-flow' || layout === 'float-aware-inline')) {
        insertionNode.appendChild(document.createElement('br'));
    } else if (compact) {
        insertionNode.appendChild(document.createTextNode(' '));
    }
    insertionNode.appendChild(translationNode);
    prepareBilingualTextFlow(node, appendTarget);
    appendTarget.appendChild(insertionNode);
    if (compact) {
        insertionNode.classList.add('only-translate-bilingual-content--inline');
    } else if (!clipped) applyBilingualInsertionLayout(node, appendTarget, insertionNode, translationNode, layout);
    prepareBilingualCardFlow(node, appendTarget);

    const fn = afterBilingualAppendCompatFn[getMainDomain(document.location.hostname)];
    if (fn) fn(node, translationNode, appendTarget, insertionNode);

    cache.set(translationState.htmlSet, node.outerHTML, 250);
    return true;
}

function notifyDiagnosticVisible(options: TranslationRequestOptions): void {
    options.onPageResult?.('visible');
    const sessionId = options.diagnostics?.sessionId;
    if (!sessionId) return;
    const extensionBrowser = (globalThis as typeof globalThis & {
        browser?: { runtime?: { sendMessage?: (message: unknown) => Promise<unknown> } }
    }).browser;
    void extensionBrowser?.runtime?.sendMessage?.({
        type: 'TRANSLATION_DIAGNOSTIC_VISIBLE',
        sessionId,
    })?.catch(() => undefined);
}

function findOwnedClassName(node: HTMLElement, className: string): HTMLElement | null {
    if (node.classList.contains(className)) return node;
    return queryOwnedElements(node, `.${className}`)[0] ?? null;
}

function queryOwnedElements(node: HTMLElement, selector: string): HTMLElement[] {
    return Array.from(node.querySelectorAll<HTMLElement>(selector))
        .filter(candidate => !hasExcludedTranslatableTextBoundary(node, candidate));
}

type BilingualInsertionLayout = 'normal-flow' | 'float-aware-inline' | 'blockified-flex' | 'preserved-flex';

function applyBilingualInsertionLayout(
    host: HTMLElement,
    appendTarget: HTMLElement,
    insertionNode: HTMLElement,
    translationNode: HTMLElement,
    layout: BilingualInsertionLayout
): void {
    if (layout === 'float-aware-inline') {
        translationNode.style.display = 'inline';
        return;
    }

    if (layout !== 'blockified-flex') return;

    setTranslationStyle(host, appendTarget, 'display', 'block');
    insertionNode.style.display = 'block';
    insertionNode.style.width = '100%';
    translationNode.style.display = 'block';
    translationNode.style.width = '100%';
}

function resolveBilingualInsertionLayout(appendTarget: HTMLElement): BilingualInsertionLayout {
    const targetDisplay = getComputedDisplay(appendTarget);
    if (!isFlexOrGridDisplay(targetDisplay)) {
        return hasPrecedingFloatSibling(appendTarget) ? 'float-aware-inline' : 'normal-flow';
    }

    const parent = appendTarget.parentElement;
    if (parent && isFlexOrGridDisplay(getComputedDisplay(parent))) return 'preserved-flex';

    return 'blockified-flex';
}

function hasPrecedingFloatSibling(element: HTMLElement): boolean {
    let sibling = element.previousElementSibling;
    while (sibling) {
        if (sibling instanceof HTMLElement) {
            const float = window.getComputedStyle(sibling).float;
            if (float === 'left' || float === 'right') return true;
        }
        sibling = sibling.previousElementSibling;
    }
    return false;
}

function getComputedDisplay(element: HTMLElement): string {
    try {
        return window.getComputedStyle(element).display || '';
    } catch (_) {
        return '';
    }
}

function isFlexOrGridDisplay(display: string): boolean {
    return display.includes('flex') || display.includes('grid');
}

function getBilingualAppendTarget(node: HTMLElement): HTMLElement {
    return getTranslationTargetAppendTarget(node, {
        mode: isFullPageTranslation() ? 'full' : 'smart',
        scope: isFullPageTranslation() ? 'full' : 'smart',
        contentRoot: document.body
    });
}
