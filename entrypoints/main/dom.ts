import { keepSelectorCompatFn, selectCompatFn, textExcludeCompatFn, type SelectCompatContext } from "@/entrypoints/main/compat";
import { withPageTranslateOverride } from '@/entrypoints/utils/pageTranslateOptOut';
import { isShareSkipOutsideBranch } from '@/entrypoints/utils/contentFilter';
import { getMainDomain } from "@/entrypoints/utils/domain";
import type { ContentUnitDecision } from "@/entrypoints/utils/contentUnitClassifier";
import {
    getCachedContentFilterDecision,
    getCachedContentUnitDecision,
    markScannedElement,
    markSkippedSubtree,
    tryUseScanBudget,
    getCachedProseEvidence,
    type ScanBudgetKind,
    type ScanContext
} from "@/entrypoints/main/translationTarget/scanContext";
import {
    getProseEvidence,
    hasSentencePunctuation,
    isInlineOnlyElement,
    isSemanticInlineTextBlock,
    MAX_INTERACTIVE_DENSITY,
    PROSE_TEXT_MIN
} from "@/entrypoints/utils/proseSignals";

// 直接翻译的标签集合（块级元素）
const directSet = new Set([
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',  // 标题
    'p', 'li', 'dd', 'blockquote',       // 段落和列表
    'figcaption'                         // 图片说明
]);

const directTextRunHostSet = new Set(['li', 'dd', 'blockquote', 'figcaption']);
const mediaAdjacentDirectTextRunHostSet = new Set(['article', 'section', 'div']);
const mediaAdjacentDirectTextBoundarySet = new Set(['figure', 'picture']);
const legacyInlineFlowHostSet = new Set(['font']);
const legacyInlineFlowBoundarySet = new Set(['blockquote']);

const legacyInlineFlowBlockedAncestorSelector = [
    'nav',
    'header',
    'footer',
    'form',
    'button',
    'menu',
    '[role="navigation"]',
    '[role="menu"]',
    '[role="menubar"]',
    '[role="toolbar"]'
].join(', ');

const inlineOnlyTextBlockSet = new Set([
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'p', 'blockquote', 'figcaption'
]);

const defaultKeepSelector = 'code, kbd, samp, var, math, .math, mjx-container';

export interface ProtectedInlinePlaceholder {
    placeholder: string;
    node: Element;
}

export interface TranslatableTextWithProtectedInline {
    text: string;
    protectedInlines: ProtectedInlinePlaceholder[];
}

export function getTranslatableTextWithProtectedInline(node: Node, excludeElement?: (element: Element) => boolean): TranslatableTextWithProtectedInline {
    const protectedInlines: ProtectedInlinePlaceholder[] = [];
    const boundary = node instanceof Element ? node : undefined;

    const collect = (current: Node): string => {
        if (current.nodeType === Node.COMMENT_NODE) return '';
        if (current instanceof Text) {
            return isInsideNonTranslatableContent(current, boundary) ? '' : current.nodeValue ?? '';
        }

        if (!(current instanceof Element)) return current.textContent ?? '';
        if (isNonTranslatableContentElement(current) || isExcludedFromTranslatableText(current) || excludeElement?.(current)) return '';

        if (isProtectedInlineElement(current)) {
            const placeholder = buildProtectedInlinePlaceholder(current, protectedInlines.length);
            protectedInlines.push({
                placeholder,
                node: cloneProtectedInline(current)
            });
            return placeholder;
        }

        let text = '';
        current.childNodes.forEach(child => {
            text += collect(child);
        });
        return text;
    };

    return {
        text: collect(node),
        protectedInlines
    };
}

export function isProtectedInlineElement(node: Element): boolean {
    if (isProseLikeInlineCode(node)) return false;
    return matchesSelectorList(node, getActiveKeepSelector());
}

function cloneProtectedInline(node: Element): Element {
    const clone = node.cloneNode(true) as Element;
    if (clone.hasAttribute('id')) clone.removeAttribute('id');
    clone.querySelectorAll('[id]').forEach(descendant => descendant.removeAttribute('id'));
    return clone;
}

function isProseLikeInlineCode(node: Element): boolean {
    if (node.tagName.toLowerCase() !== 'code' || node.closest('pre')) return false;

    const rawText = node.textContent ?? '';
    const text = rawText.replace(/\s+/g, ' ').trim();
    if (text.length < PROSE_TEXT_MIN) return false;

    const wordCount = text.split(/\s+/).filter(Boolean).length;
    if (wordCount < 12) return false;
    if (!hasSentencePunctuation(text) && wordCount < 16) return false;

    // Long prose is occasionally wrapped in <code> purely for typography.
    // Keep real commands and source code protected even when they contain many words.
    if (/^\s*(?:const|let|var|function|class|import|export|def|from|if|for|while|return|select|insert|update|delete)\b/im.test(rawText)) {
        return false;
    }
    if (/(?:=>|===?|!==?|\b(?:npm|pnpm|yarn|pip|docker|git)\s+[-\w]|(?:^|\s)--[\w-]+)/i.test(text)) {
        return false;
    }

    const syntaxCharacterCount = (text.match(/[{}[\];=<>`]/g) ?? []).length;
    return syntaxCharacterCount / text.length < 0.025;
}

function getActiveKeepSelector(): string {
    const url = location.href.split('?')[0] ?? location.href;
    const siteSelector = keepSelectorCompatFn[getMainDomain(url)];
    return [defaultKeepSelector, siteSelector].filter(Boolean).join(', ');
}

function matchesSelectorList(node: Element, selectorList: string): boolean {
    return splitSelectorList(selectorList).some(selector => {
        try {
            return node.matches(selector);
        } catch {
            return false;
        }
    });
}

function splitSelectorList(selectorList: string): string[] {
    return selectorList
        .split(',')
        .map(selector => selector.trim())
        .filter(Boolean);
}

export function renderTextWithProtectedInline(
    text: string,
    protectedInlines: ProtectedInlinePlaceholder[]
): DocumentFragment | null {
    if (!protectedInlines.length) {
        const fragment = document.createDocumentFragment();
        fragment.append(text);
        return fragment;
    }

    const placeholderMap = new Map(protectedInlines.map(item => [item.placeholder, item.node]));
    const counts = new Map(protectedInlines.map(item => [item.placeholder, 0]));
    const pattern = new RegExp(protectedInlines.map(item => escapeRegExp(item.placeholder)).join('|'), 'g');
    let match: RegExpExecArray | null;

    while ((match = pattern.exec(text)) !== null) {
        const placeholder = match[0];
        counts.set(placeholder, (counts.get(placeholder) ?? 0) + 1);
    }

    if (protectedInlines.some(item => counts.get(item.placeholder) !== 1)) {
        return null;
    }

    const fragment = document.createDocumentFragment();
    let cursor = 0;
    pattern.lastIndex = 0;

    while ((match = pattern.exec(text)) !== null) {
        const placeholder = match[0];
        if (match.index > cursor) {
            fragment.append(text.slice(cursor, match.index));
        }
        const protectedNode = placeholderMap.get(placeholder);
        if (!protectedNode) return null;
        fragment.append(protectedNode.cloneNode(true));
        cursor = match.index + placeholder.length;
    }

    if (cursor < text.length) {
        fragment.append(text.slice(cursor));
    }

    return fragment;
}

export function buildProtectedInlinePlaceholder(node: Element, index: number): string {
    return `__ONLY_TRANSLATE_INLINE_${index}_${hashString(node.outerHTML)}__`;
}

function hashString(value: string): string {
    let hash = 0;
    for (let i = 0; i < value.length; i++) {
        hash = ((hash << 5) - hash + value.charCodeAt(i)) | 0;
    }
    return Math.abs(hash).toString(36);
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 需要跳过的标签
const skipSet = new Set([
    'html', 'body', 'script', 'style', 'noscript', 'iframe',
    'input', 'textarea', 'select', 'button', 'code', 'pre',
    'template', 'summary',
]);

// 需要跳过的 ARIA role（交互式 UI 元素）
const skipAriaRoles = new Set([
    'button', 'menuitem', 'menuitemcheckbox', 'menuitemradio',
    'tab', 'menu', 'menubar', 'tablist', 'toolbar', 'navigation',
]);

const translationContentClass = 'only-translate-bilingual-content';
const translatedAttr = 'data-fr-translated';
export const DIRECT_TEXT_TARGET_ATTR = 'data-fr-direct-text-target';
const nonTranslatableContentSelector = 'script, style, noscript, template, iframe';

type ContentFilterDecision = 'keep' | 'skip-self' | 'skip-subtree';

export interface GrabAllNodeOptions {
    contentFilter?: (element: Element) => ContentFilterDecision;
    contentUnitClassifier?: (element: Element) => ContentUnitDecision;
    shouldSkipSubtree?: (element: Element) => boolean;
    siteCompatMode?: SelectCompatContext['mode'];
    manualSelection?: boolean;
    scanContext?: ScanContext;
    scanBudget?: ScanBudgetKind;
    translateFirstLineText?: (textNode: Text, text: string) => void;
    translateButtonText?: (node: HTMLElement) => void;
    enableDirectTextRunWrapper?: boolean;
    directTextRunWrapperCollector?: Set<Element>;
}

function isElementNode(node: Node | null | undefined): node is Element {
    return node instanceof Element;
}

function isHTMLElementNode(node: Node | null | undefined): node is HTMLElement {
    return node instanceof HTMLElement;
}

// 内联元素集合（可以包含在其他元素内的元素）
export const inlineSet = new Set([
    'a', 'b', 'strong', 'span', 'em', 'i', 'u', 'small', 'sub', 'sup',
    'font', 'mark', 's', 'cite', 'q', 'abbr', 'time', 'ruby', 'bdi', 'bdo',
    'img', 'br', 'wbr', 'svg', 'mjx-container'
]);

// 传入父节点，返回所有需要翻译的 DOM 元素数组
export function grabAllNode(rootNode: Node, options: GrabAllNodeOptions = {}): Element[] {
    if (!rootNode) return [];

    const result: Element[] = [];

    const walker = document.createTreeWalker(
        rootNode,
        NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
        {
            acceptNode: (node: Node): number => {
                if (node instanceof Text) return NodeFilter.FILTER_ACCEPT;

                if (!(node instanceof Element)) return NodeFilter.FILTER_SKIP;

                markScannedElement(options.scanContext);
                const tag = node.tagName.toLowerCase();

                if (tag === 'mjx-container') {
                    markSkippedSubtree(options.scanContext);
                    return NodeFilter.FILTER_REJECT;
                }

                const contentFilterDecision = options.contentFilter
                    ? getCachedContentFilterDecision(options.scanContext, node, options.contentFilter)
                    : undefined;
                if (contentFilterDecision === 'skip-subtree') {
                    markSkippedSubtree(options.scanContext);
                    return NodeFilter.FILTER_REJECT;
                }
                if (contentFilterDecision === 'skip-self') {
                    return NodeFilter.FILTER_SKIP;
                }

                if (options.shouldSkipSubtree?.(node)) {
                    markSkippedSubtree(options.scanContext);
                    return NodeFilter.FILTER_REJECT;
                }

                // 跳过黑名单标签
                const role = node.getAttribute('role') ?? '';

                if (skipSet.has(tag) ||
                    node.classList?.contains(translationContentClass) ||
                    node.closest?.(`.${translationContentClass}, [${translatedAttr}="true"]`) ||
                    node.classList?.contains('sr-only') ||
                    node.classList?.contains('notranslate') ||
                    skipAriaRoles.has(role)) {
                    markSkippedSubtree(options.scanContext);
                    return NodeFilter.FILTER_REJECT;
                }

                // 跳过隐藏元素（hidden 属性、aria-hidden 或 CSS display:none）
                if (node.hasAttribute('hidden') || node.getAttribute('aria-hidden') === 'true') {
                    markSkippedSubtree(options.scanContext);
                    return NodeFilter.FILTER_REJECT;
                }
                if (node.getAttribute('translate') === 'no') {
                    markSkippedSubtree(options.scanContext);
                    return NodeFilter.FILTER_REJECT;
                }
                try {
                    if (window.getComputedStyle(node).display === 'none') {
                        markSkippedSubtree(options.scanContext);
                        return NodeFilter.FILTER_REJECT;
                    }
                } catch (_) {}

                // 在初始全局翻译时 跳过页面级 header 与 footer
                // 跳过页面级 footer
                if (tag === 'footer') {
                    markSkippedSubtree(options.scanContext);
                    return NodeFilter.FILTER_REJECT;
                }
                // 跳过包含导航元素的 header（页面导航栏），但保留不含导航的 header（文章标题区）
                if (tag === 'header' && node.querySelector('nav, [role="navigation"]')) {
                    markSkippedSubtree(options.scanContext);
                    return NodeFilter.FILTER_REJECT;
                }

                if (!tryUseScanBudget(options.scanContext, options.scanBudget)) {
                    return NodeFilter.FILTER_REJECT;
                }

                const contentUnitDecision = options.contentUnitClassifier
                    ? getCachedContentUnitDecision(options.scanContext, node, options.contentUnitClassifier)
                    : undefined;
                if (contentUnitDecision?.action === 'skip' && contentUnitDecision.confidence >= 0.85) {
                    markSkippedSubtree(options.scanContext);
                    return NodeFilter.FILTER_REJECT;
                }

                // 检查是否只包含有效文本内容
                let hasText = false;
                let hasElement = false;
                let hasNonEmptyElement = false;

                for (const child of node.childNodes) {
                    if (child.nodeType === Node.ELEMENT_NODE) {
                        hasElement = true;
                        // 检查子元素是否包含文本
                        if (child.textContent?.trim()) {
                            hasNonEmptyElement = true;
                        }
                    }
                    if (child.nodeType === Node.TEXT_NODE && child.textContent?.trim()) {
                        hasText = true;
                    }
                }

                // 如果语义正文块只包含文本/内联节点，保留整个块作为翻译目标。
                if (isInlineOnlyDirectTextBlock(node, tag)) {
                    return NodeFilter.FILTER_ACCEPT;
                }
                if (isInlineOnlyReadableBlock(node, tag, options.scanContext)) {
                    return NodeFilter.FILTER_ACCEPT;
                }
                if (hasNonEmptyElement) {
                    return NodeFilter.FILTER_SKIP;
                }

                if (hasText && !hasElement) {
                    return NodeFilter.FILTER_ACCEPT;
                }

                // 如果有子元素，继续遍历
                if (node.childNodes.length > 0) {
                    return NodeFilter.FILTER_SKIP;
                }

                return NodeFilter.FILTER_REJECT;
            }
        }
    );

    const candidates: Node[] = [];
    let currentNode: Node | null;
    while (currentNode = walker.nextNode()) {
        candidates.push(currentNode);
    }

    // 先快照再调用 grabNode：direct-text 包装会移动 DOM 节点，
    // 边使用 live TreeWalker 边 mutate DOM 会让游标语义变脆弱。
    for (const candidate of candidates) {
        const newlineTargets = collectPreservedNewlineTextTargets(candidate, options);
        if (newlineTargets) {
            result.push(...newlineTargets);
            continue;
        }
        const translateNode = grabNode(candidate as Element | Text, options);
        if (translateNode) {
            result.push(translateNode);
        }
    }
    return removeNestedTranslateNodes(Array.from(new Set(result)));
}

function removeNestedTranslateNodes(nodes: Element[]): Element[] {
    const sorted = Array.from(new Set(nodes))
        .sort((left, right) => getNodeDepth(right) - getNodeDepth(left) || compareDocumentOrder(left, right));
    const kept: Element[] = [];
    const ancestorsOfKept = new WeakSet<Element>();

    for (const node of sorted) {
        if (ancestorsOfKept.has(node)) continue;
        kept.push(node);

        let ancestor = node.parentElement;
        while (ancestor) {
            ancestorsOfKept.add(ancestor);
            ancestor = ancestor.parentElement;
        }
    }

    return kept.sort(compareDocumentOrder);
}

function compareDocumentOrder(left: Element, right: Element): number {
    if (left === right) return 0;
    const position = left.compareDocumentPosition(right);
    if (position & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
    if (position & Node.DOCUMENT_POSITION_PRECEDING) return 1;
    return 0;
}

function getNodeDepth(node: Element): number {
    let depth = 0;
    let current: Element | null = node;
    while (current.parentElement) {
        depth += 1;
        current = current.parentElement;
    }

    return depth;
}

// 返回最终应该翻译的父节点或 false
const directTextTargetSelector = `[${DIRECT_TEXT_TARGET_ATTR}="true"]`;

interface SplitTextGroup {
    host: Element;
    pieces: Node[];
    canMerge: boolean;
}

const splitTextGroups = new WeakMap<Element, SplitTextGroup>();
const preservedNewlineHostTags = new Set(['p', 'li', 'dd', 'blockquote', 'figcaption', 'div']);
const preservedNewlineExcludedSelector = [
    legacyInlineFlowBlockedAncestorSelector,
    'pre', 'code', 'textarea', 'input', 'select',
    '[role="button"]', '[role="tab"]', '[role="tablist"]',
    '[hidden]', '[aria-hidden="true"]', '[contenteditable]:not([contenteditable="false"])',
    '.notranslate', '[translate="no"]',
    `.${translationContentClass}`, `[${translatedAttr}="true"]`, directTextTargetSelector
].join(', ');

export function collectPreservedNewlineTextTargets(node: Node, options: GrabAllNodeOptions): Element[] | null {
    if (options.enableDirectTextRunWrapper === false) return null;
    const host = node instanceof Text ? node.parentElement : node instanceof Element ? node : null;
    if (!host || !preservedNewlineHostTags.has(host.tagName.toLowerCase())) return null;
    if (host.childNodes.length !== 1 || !(host.firstChild instanceof Text)) return null;
    const source = host.firstChild;
    const text = source.data;
    if (text.length <= 3072 || !text.includes('\n')) return null;
    if (host.closest(withPageTranslateOverride(preservedNewlineExcludedSelector, host, options.scanContext?.allowedPageTranslateRoot)) || shouldSkipDirectTextHost(host, host.tagName.toLowerCase())) return null;
    if (hasContentFilterSkip(host, options) || hasContentFilterSkipSelfAncestor(host, options)) return null;
    if (isJSONContent(host) || isMainlyNumericContent(host) || getProseEvidence(host).strength === 'none') return null;
    try {
        const style = window.getComputedStyle(host);
        if (!['pre-wrap', 'pre-line'].includes(style.whiteSpace) || style.visibility === 'hidden' || style.visibility === 'collapse') return null;
    } catch (_) {
        return null;
    }

    // 保留空行作为独立文本节点，段内单换行仍属于同一个翻译目标。
    const parts = text.split(/(\r?\n[\t ]*\r?\n(?:[\t ]*\r?\n)*)/)
        .flatMap(part => part.trim() ? splitOversizedTextParagraph(part) : [part])
        .filter(Boolean);
    const group: SplitTextGroup = { host, pieces: [], canMerge: true };
    const targets: Element[] = [];
    let remaining = source;
    for (let index = 0; index < parts.length; index++) {
        const part = parts[index];
        const piece = remaining;
        if (index < parts.length - 1) remaining = piece.splitText(part.length);
        if (part.trim().length < 3) {
            group.pieces.push(piece);
            continue;
        }
        const wrapper = host.ownerDocument.createElement('span');
        wrapper.setAttribute(DIRECT_TEXT_TARGET_ATTR, 'true');
        host.insertBefore(wrapper, piece);
        wrapper.appendChild(piece);
        group.pieces.push(wrapper);
        splitTextGroups.set(wrapper, group);
        options.directTextRunWrapperCollector?.add(wrapper);
        targets.push(wrapper);
    }
    return targets;
}

function splitOversizedTextParagraph(text: string): string[] {
    const parts: string[] = [];
    while (text) {
        let limit = 0;
        let markupLength = 0;
        // 同时遵守文本和序列化 HTML 上限，避免转义字符使 wrapper 再次被丢弃。
        for (const character of text) {
            const cost = character === '&' ? 5 : character === '<' || character === '>' ? 4 : character.length;
            if (limit + character.length > 3072 || markupLength + cost > 4000) break;
            limit += character.length;
            markupLength += cost;
        }
        if (limit === text.length) {
            parts.push(text);
            break;
        }
        const prefix = text.slice(0, limit);
        const newline = prefix.lastIndexOf('\n');
        if (newline >= limit / 2) {
            const boundary = newline > 0 && text[newline - 1] === '\r' ? newline - 1 : newline;
            parts.push(text.slice(0, boundary), text.slice(boundary, newline + 1));
            text = text.slice(newline + 1);
            continue;
        }
        const whitespace = /\s+\S*$/.exec(prefix);
        if (whitespace && whitespace.index >= limit / 2) {
            const boundary = whitespace.index;
            const separator = /^\s+/.exec(text.slice(boundary))![0];
            parts.push(text.slice(0, boundary), separator);
            text = text.slice(boundary + separator.length);
        } else {
            parts.push(prefix);
            text = text.slice(limit);
        }
    }
    return parts;
}

type DirectTextRunKind = 'hard-break-flow' | 'mixed-block' | 'legacy-inline-flow';

interface DirectTextRunContext {
    host: Element;
    directChild: ChildNode | null;
    kind: DirectTextRunKind;
}

function isDirectTextTargetElement(node: Element): boolean {
    return node.getAttribute(DIRECT_TEXT_TARGET_ATTR) === 'true';
}

function findClosestDirectTextTarget(node: Node): Element | null {
    const element = node instanceof Element ? node : node.parentElement;
    return element?.closest(directTextTargetSelector) ?? null;
}

function findDirectTextRunTarget(node: Node, options: GrabAllNodeOptions): Element | false {
    if (options.enableDirectTextRunWrapper === false) return false;

    const existingWrapper = findClosestDirectTextTarget(node);
    if (existingWrapper) return existingWrapper;

    const context = resolveDirectTextRunContext(node);
    if (!context) return false;

    const { host, directChild, kind } = context;
    const hostTag = host.tagName.toLowerCase();
    const requiresMediaBoundary = kind === 'mixed-block' && mediaAdjacentDirectTextRunHostSet.has(hostTag);
    if (shouldSkipDirectTextHost(host, hostTag)) return false;
    if (host.closest(`.${translationContentClass}, [${translatedAttr}="true"]`)) return false;
    if (hasContentFilterSkipSelfAncestor(host, options)) return false;
    if (requiresMediaBoundary && isInsideLegacyInlineFlowBlockedArea(host)) return false;
    if (kind === 'hard-break-flow' && !shouldUseHardBreakFlowHost(host)) return false;
    if (kind === 'mixed-block' && !hasDirectBlockBoundary(host)) return false;
    if (kind === 'legacy-inline-flow' && !shouldUseLegacyInlineFlowHost(host, options)) return false;

    const run = kind === 'hard-break-flow'
        ? findHardBreakFlowRun(host, directChild)
        : kind === 'legacy-inline-flow'
            ? findLegacyInlineFlowRun(host, directChild)
            : findDirectTextRun(host, directChild);
    if (!run) return false;
    if (requiresMediaBoundary &&
        !isDirectTextRunAdjacentToMediaBlock(run) &&
        !isReadableArticleDirectTextRun(host, run)) return false;

    const runWrapper = run.find(child => child instanceof Element && isDirectTextTargetElement(child)) as Element | undefined;
    if (runWrapper) return runWrapper;

    return wrapDirectTextRun(host, run, options);
}

function resolveDirectTextRunContext(node: Node): DirectTextRunContext | null {
    if (node instanceof Element && hasDirectHardBreakBoundary(node)) {
        return { host: node, directChild: null, kind: 'hard-break-flow' };
    }

    if (node instanceof Element && isMixedBlockTextRunHost(node)) {
        return { host: node, directChild: null, kind: 'mixed-block' };
    }

    if (node instanceof Element && legacyInlineFlowHostSet.has(node.tagName.toLowerCase())) {
        return { host: node, directChild: null, kind: 'legacy-inline-flow' };
    }

    let current: Node | null = node;
    while (current?.parentNode) {
        const parent = current.parentNode as Node | null;
        if (parent instanceof Element && hasDirectHardBreakBoundary(parent)) {
            return {
                host: parent,
                directChild: current as ChildNode,
                kind: 'hard-break-flow'
            };
        }
        if (parent instanceof Element && isMixedBlockTextRunHost(parent)) {
            return {
                host: parent,
                directChild: current as ChildNode,
                kind: 'mixed-block'
            };
        }
        if (parent instanceof Element && legacyInlineFlowHostSet.has(parent.tagName.toLowerCase())) {
            return {
                host: parent,
                directChild: current as ChildNode,
                kind: 'legacy-inline-flow'
            };
        }
        current = parent;
    }

    return null;
}

function isMixedBlockTextRunHost(node: Element): boolean {
    const tag = node.tagName.toLowerCase();
    return directTextRunHostSet.has(tag) || mediaAdjacentDirectTextRunHostSet.has(tag);
}

function hasDirectBlockBoundary(host: Element): boolean {
    return Array.from(host.children)
        .some(child => !inlineSet.has(child.tagName.toLowerCase()));
}

function hasDirectHardBreakBoundary(host: Element): boolean {
    return Array.from(host.children).some(child => child.tagName.toLowerCase() === 'br');
}

function shouldUseHardBreakFlowHost(host: Element): boolean {
    if (!hasDirectHardBreakBoundary(host)) return false;
    if (isInsideLegacyInlineFlowBlockedArea(host)) return false;
    return collectHardBreakFlowRuns(host).some(hasReadableHardBreakFlowRun);
}

function findHardBreakFlowRun(host: Element, directChild: ChildNode | null): ChildNode[] | null {
    let selectedRun: ChildNode[] | null = null;
    let firstReadableRun: ChildNode[] | null = null;
    let currentRun: ChildNode[] = [];

    const flush = () => {
        if (!currentRun.length) return;

        const candidate = currentRun;
        currentRun = [];
        if (!hasReadableHardBreakFlowRun(candidate)) return;

        if (directChild && candidate.includes(directChild)) {
            selectedRun = candidate;
            return;
        }

        if (!directChild && !firstReadableRun) {
            firstReadableRun = candidate;
        }
    };

    host.childNodes.forEach(child => {
        if (isLegacyParagraphBreakElement(child)) {
            flush();
            return;
        }

        if (child.nodeType === Node.COMMENT_NODE) return;

        if (isHardBreakFlowRunNode(child)) {
            currentRun.push(child);
            return;
        }

        flush();
    });
    flush();

    return directChild ? selectedRun : firstReadableRun;
}

function collectHardBreakFlowRuns(host: Element): ChildNode[][] {
    const runs: ChildNode[][] = [];
    let currentRun: ChildNode[] = [];

    const flush = () => {
        if (currentRun.length) runs.push(currentRun);
        currentRun = [];
    };

    host.childNodes.forEach(child => {
        if (isLegacyParagraphBreakElement(child)) {
            flush();
            return;
        }
        if (child.nodeType === Node.COMMENT_NODE) return;
        if (isHardBreakFlowRunNode(child)) {
            currentRun.push(child);
            return;
        }
        flush();
    });
    flush();

    return runs;
}

function isHardBreakFlowRunNode(node: ChildNode): boolean {
    if (node instanceof Text) return true;
    if (!(node instanceof Element)) return false;
    if (node.querySelector('br')) return false;
    return isDirectTextRunNode(node);
}

function hasReadableHardBreakFlowRun(run: ChildNode[]): boolean {
    if (!hasReadableDirectTextRun(run)) return false;

    const anchors = run.flatMap(child => {
        if (!(child instanceof Element)) return [];
        return [
            ...(child.matches('a') ? [child] : []),
            ...Array.from(child.querySelectorAll('a'))
        ];
    });
    if (anchors.length < 3) return true;

    const text = getDirectTextRunText(run).replace(/\s+/g, ' ').trim();
    if (!text) return false;
    const linkTextLength = anchors.reduce(
        (sum, anchor) => sum + getTranslatableText(anchor).replace(/\s+/g, ' ').trim().length,
        0
    );
    return linkTextLength / text.length < MAX_INTERACTIVE_DENSITY;
}

function findDirectTextRun(host: Element, directChild: ChildNode | null): ChildNode[] | null {
    let selectedRun: ChildNode[] | null = null;
    let firstReadableRun: ChildNode[] | null = null;
    let currentRun: ChildNode[] = [];

    const flush = () => {
        if (!currentRun.length) return;

        const candidate = currentRun;
        currentRun = [];
        if (!hasReadableDirectTextRun(candidate)) return;

        if (directChild && candidate.includes(directChild)) {
            selectedRun = candidate;
            return;
        }

        if (!directChild && !firstReadableRun) {
            firstReadableRun = candidate;
        }
    };

    host.childNodes.forEach(child => {
        if (isDirectTextRunNode(child)) {
            currentRun.push(child);
            return;
        }
        flush();
    });
    flush();

    return selectedRun ?? firstReadableRun;
}

function findLegacyInlineFlowRun(host: Element, directChild: ChildNode | null): ChildNode[] | null {
    let selectedRun: ChildNode[] | null = null;
    let firstReadableRun: ChildNode[] | null = null;
    let currentRun: ChildNode[] = [];
    let breakBuffer: ChildNode[] = [];

    const flushRun = () => {
        if (!currentRun.length) return;

        const candidate = currentRun;
        currentRun = [];
        if (!hasReadableDirectTextRun(candidate)) return;

        if (directChild && candidate.includes(directChild)) {
            selectedRun = candidate;
            return;
        }

        if (!directChild && !firstReadableRun) {
            firstReadableRun = candidate;
        }
    };

    const flushBreakBuffer = () => {
        if (!breakBuffer.length) return;

        const boundary = isLegacyParagraphBreakBuffer(breakBuffer);
        const buffered = breakBuffer;
        breakBuffer = [];

        if (boundary) {
            flushRun();
            return;
        }

        currentRun.push(...buffered);
    };

    host.childNodes.forEach(child => {
        if (isLegacyParagraphBreakElement(child)) {
            breakBuffer.push(child);
            return;
        }

        if (breakBuffer.length && isWhitespaceTextNode(child)) {
            breakBuffer.push(child);
            return;
        }

        if (child.nodeType === Node.COMMENT_NODE) {
            return;
        }

        flushBreakBuffer();

        if (isLegacyInlineFlowRunNode(child)) {
            currentRun.push(child);
            return;
        }

        flushRun();
    });

    flushBreakBuffer();
    flushRun();

    return selectedRun ?? firstReadableRun;
}

function shouldUseLegacyInlineFlowHost(host: Element, options: GrabAllNodeOptions): boolean {
    if (hasContentFilterSkip(host, options)) return false;
    if (isInsideLegacyInlineFlowBlockedArea(host)) return false;
    if (!hasSafeLegacyInlineFlowChildren(host)) return false;
    if (!hasDirectReadableTextChild(host)) return false;
    if (!hasLegacyParagraphBoundary(host)) return false;

    const evidence = getProseEvidence(host, {
        getText: element => getTranslatableText(element)
    });

    return evidence.strength !== 'none';
}

function hasContentFilterSkip(node: Element, options: GrabAllNodeOptions): boolean {
    if (!options.contentFilter) return false;

    return getCachedContentFilterDecision(options.scanContext, node, options.contentFilter) !== 'keep';
}

function isInsideLegacyInlineFlowBlockedArea(host: Element): boolean {
    try {
        return Boolean(host.closest(legacyInlineFlowBlockedAncestorSelector));
    } catch {
        return false;
    }
}

function isDirectTextRunAdjacentToMediaBlock(run: ChildNode[]): boolean {
    const first = run[0];
    const last = run[run.length - 1];
    if (!first || !last) return false;

    return isMediaAdjacentTextBoundary(findMeaningfulSibling(first, 'previous')) ||
        isMediaAdjacentTextBoundary(findMeaningfulSibling(last, 'next'));
}

function isReadableArticleDirectTextRun(host: Element, run: ChildNode[]): boolean {
    if (!host.closest('article, main')) return false;

    const unwrappedText = run
        .filter((child): child is Text => child instanceof Text)
        .map(child => child.textContent ?? '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (unwrappedText.length < PROSE_TEXT_MIN) return false;

    const text = getDirectTextRunText(run).replace(/\s+/g, ' ').trim();
    if (!hasSentencePunctuation(text)) return false;

    const interactiveTextLength = run.reduce((sum, child) => {
        if (!(child instanceof Element)) return sum;

        const interactiveElements = child.matches('a, button, [role="button"], input')
            ? [child]
            : Array.from(child.querySelectorAll('a, button, [role="button"], input'));

        return sum + interactiveElements.reduce(
            (interactiveSum, element) => interactiveSum + getTranslatableText(element).replace(/\s+/g, ' ').trim().length,
            0
        );
    }, 0);

    return interactiveTextLength / text.length < MAX_INTERACTIVE_DENSITY;
}

function findMeaningfulSibling(node: ChildNode, direction: 'previous' | 'next'): ChildNode | null {
    let sibling = direction === 'previous' ? node.previousSibling : node.nextSibling;

    while (sibling) {
        if (sibling.nodeType === Node.COMMENT_NODE || isWhitespaceTextNode(sibling)) {
            sibling = direction === 'previous' ? sibling.previousSibling : sibling.nextSibling;
            continue;
        }

        return sibling;
    }

    return null;
}

function isMediaAdjacentTextBoundary(node: ChildNode | null): boolean {
    if (!(node instanceof Element)) return false;

    return mediaAdjacentDirectTextBoundarySet.has(node.tagName.toLowerCase());
}

function hasSafeLegacyInlineFlowChildren(host: Element): boolean {
    return Array.from(host.childNodes).every(child => {
        if (child instanceof Text) return true;
        if (child.nodeType === Node.COMMENT_NODE) return true;
        if (!(child instanceof Element)) return false;

        const tag = child.tagName.toLowerCase();
        if (legacyInlineFlowBoundarySet.has(tag)) return true;
        return inlineSet.has(tag) && isSafeInlineRunElement(child, tag);
    });
}

function hasDirectReadableTextChild(host: Element): boolean {
    return Array.from(host.childNodes).some(child =>
        child instanceof Text && child.textContent?.trim()
    );
}

function hasLegacyParagraphBoundary(host: Element): boolean {
    let breakCount = 0;

    for (const child of Array.from(host.childNodes)) {
        if (isLegacyParagraphBreakElement(child)) {
            breakCount += 1;
            if (breakCount >= 2) return true;
            continue;
        }

        if (breakCount > 0 && isWhitespaceTextNode(child)) continue;
        breakCount = 0;
    }

    return false;
}

function isLegacyInlineFlowRunNode(node: ChildNode): boolean {
    if (node instanceof Text) return true;
    if (!(node instanceof Element)) return false;

    const tag = node.tagName.toLowerCase();
    return inlineSet.has(tag) && isSafeInlineRunElement(node, tag);
}

function isLegacyParagraphBreakBuffer(nodes: ChildNode[]): boolean {
    return nodes.filter(isLegacyParagraphBreakElement).length >= 2;
}

function isLegacyParagraphBreakElement(node: Node): node is HTMLBRElement {
    return node instanceof Element && node.tagName.toLowerCase() === 'br';
}

function isWhitespaceTextNode(node: Node): boolean {
    return node instanceof Text && !node.textContent?.trim();
}

function isDirectTextRunNode(node: ChildNode): boolean {
    if (node instanceof Text) return true;
    if (!(node instanceof Element)) return false;

    const tag = node.tagName.toLowerCase();
    return inlineSet.has(tag) && isSafeInlineRunElement(node, tag);
}

function isSafeInlineRunElement(node: Element, tag: string, allowProtectedCode = false): boolean {
    if (skipSet.has(tag) && !(allowProtectedCode && tag === 'code' && isProtectedInlineElement(node))) return false;
    if (node.classList?.contains(translationContentClass)) return false;
    if (node.classList?.contains('notranslate')) return false;
    if (node.getAttribute?.('translate') === 'no') return false;
    if (node.hasAttribute('hidden')) return false;
    if (node.getAttribute('aria-hidden') === 'true') return false;
    if (node instanceof HTMLElement && node.isContentEditable) return false;
    if (skipAriaRoles.has(node.getAttribute('role') ?? '')) return false;

    try {
        const style = window.getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return false;
    } catch (_) {}

    return true;
}

function shouldSkipDirectTextHost(node: Element, tag: string): boolean {
    if (skipSet.has(tag)) return true;
    if (node.classList?.contains('notranslate')) return true;
    if (node.getAttribute?.('translate') === 'no') return true;
    if (node.hasAttribute('hidden')) return true;
    if (node.getAttribute('aria-hidden') === 'true') return true;
    if (node instanceof HTMLElement && node.isContentEditable) return true;
    if (skipAriaRoles.has(node.getAttribute('role') ?? '')) return true;

    try {
        if (window.getComputedStyle(node).display === 'none') return true;
    } catch (_) {}

    return false;
}

function hasReadableDirectTextRun(run: ChildNode[]): boolean {
    return getDirectTextRunText(run).trim().length >= 3;
}

function getDirectTextRunText(run: ChildNode[]): string {
    return run.map(child => getTranslatableText(child)).join('');
}

export function wrapDirectTextRun(host: Element, run: ChildNode[], options: GrabAllNodeOptions, allowShortText = false): Element | false {
    const first = run[0];
    if (!first) return false;

    const wrapper = host.ownerDocument.createElement('span');
    wrapper.setAttribute(DIRECT_TEXT_TARGET_ATTR, 'true');
    host.insertBefore(wrapper, first);
    run.forEach(child => wrapper.appendChild(child));
    options.directTextRunWrapperCollector?.add(wrapper);

    if (shouldSkipNode(wrapper, wrapper.tagName.toLowerCase()) && !(allowShortText
        && (wrapper.textContent?.trim().length ?? 0) < 3
        && !isMainlyNumericContent(wrapper))) {
        unwrapDirectTextTarget(wrapper);
        options.directTextRunWrapperCollector?.delete(wrapper);
        return false;
    }

    return wrapper;
}

export function cleanupDirectTextTargets(wrappers: Iterable<Element>, keep: Iterable<Element> = []): void {
    const keepers = Array.from(new Set(keep));
    const candidates = Array.from(new Set(wrappers))
        .sort((left, right) => getNodeDepth(right) - getNodeDepth(left) || compareDocumentOrder(left, right));

    for (const wrapper of candidates) {
        if (!isDirectTextTargetElement(wrapper)) continue;
        if (!wrapper.parentNode) continue;
        if (wrapper.closest(`[${translatedAttr}="true"]`)) continue;
        if (shouldKeepDirectTextTarget(wrapper, keepers)) continue;

        unwrapDirectTextTarget(wrapper);
    }
}

export function unwrapDirectTextTarget(wrapper: Element): void {
    const parent = wrapper.parentNode;
    const group = splitTextGroups.get(wrapper);
    splitTextGroups.delete(wrapper);
    if (!parent) {
        wrapper.remove();
        return;
    }

    const children = Array.from(wrapper.childNodes);
    while (wrapper.firstChild) {
        parent.insertBefore(wrapper.firstChild, wrapper);
    }
    wrapper.remove();
    if (group) {
        const index = group.pieces.indexOf(wrapper);
        group.pieces.splice(index, 1, ...children);
        if (children.length !== 1 || !(children[0] instanceof Text)) group.canMerge = false;
        // 只合并本次切分的相邻文本，不触碰网站后来插入或修改的其他节点。
        if (group.canMerge && group.pieces.length > 0 && group.pieces.every(piece => piece instanceof Text && piece.parentNode === group.host)
            && group.pieces.every((piece, position) => position === 0 || group.pieces[position - 1].nextSibling === piece)) {
            const first = group.pieces[0] as Text;
            first.data = group.pieces.map(piece => piece.textContent).join('');
            group.pieces.slice(1).forEach(piece => piece.parentNode?.removeChild(piece));
            group.pieces = [first];
        }
    }
}

function shouldKeepDirectTextTarget(wrapper: Element, keepers: Element[]): boolean {
    return keepers.some(keeper =>
        keeper === wrapper ||
        wrapper.contains(keeper)
    );
}

export function grabNode(node: Node | null | undefined, options: GrabAllNodeOptions = {}): Element | false {
    // 空节点检查
    if (!node) return false;

    if (node instanceof Element && isDirectTextTargetElement(node)) {
        return node;
    }

    // 对于 Text 节点，尝试找到其可翻译的父节点
    if (node instanceof Text) {
        const directTextTarget = findDirectTextRunTarget(node, options);
        if (directTextTarget) return directTextTarget;

        const parentOrSelf = findTranslatableParent(node, options);
        if (parentOrSelf) {
            return parentOrSelf;
        }
        return false;
    }

    if (!isElementNode(node)) return false;

    const curTag = node.tagName.toLowerCase();

    if (isButton(node, curTag)) {
        return handleButtonTranslation(node, options);
    }

    // 1. 快速过滤：跳过不需要翻译的节点
    if (shouldSkipNode(node, curTag)) return false;

    const embeddedReadableTarget = findKnownEmbeddedReadableTarget(node, curTag, options);
    if (embeddedReadableTarget) return embeddedReadableTarget;

    const directTextTarget = findDirectTextRunTarget(node, options);
    if (directTextTarget) return directTextTarget;

    // 2. 特殊适配：根据域名进行特殊处理
    const domainHandler = selectCompatFn[getMainDomain(location.href.split('?')[0])];
    if (domainHandler) {
        const result = domainHandler(node, {
            mode: options.siteCompatMode ?? 'smart',
            manual: options.manualSelection
        });
        // 如果返回的是对象且包含skip属性为true，则跳过该节点
        if (result && typeof result === 'object' && 'skip' in result && result.skip === true) {
            return false;
        }
        // 如果返回值为节点或其他真值，则返回该值作为翻译节点
        if (result instanceof Element) return result;
    }

    if (!tryUseScanBudget(options.scanContext, options.scanBudget)) return false;

    const contentUnitDecision = options.contentUnitClassifier
        ? getCachedContentUnitDecision(options.scanContext, node, options.contentUnitClassifier)
        : undefined;
    if (contentUnitDecision?.action === 'skip' && contentUnitDecision.confidence >= 0.85) return false;
    if (contentUnitDecision?.action === 'allow' && contentUnitDecision.confidence >= 0.7) return node;
    if (hasContentFilterSkipSelfAncestor(node, options)) return false;

    // 3. 直接翻译：块级元素
    if (directSet.has(curTag)) return node;
    if (isInlineOnlyReadableBlock(node, curTag, options.scanContext)) return node;

    // 5. 内联元素处理：向上查找合适的父节点
    if (isInlineElement(node, curTag)) {
        return findTranslatableParent(node, options);
    }

    // 6. 首行文本处理：处理 div 和 label 的首行文本
    if (curTag === 'div' || curTag === 'label') {
        return handleFirstLineText(node, options);
    }

    return false;
}

function hasContentFilterSkipSelfAncestor(node: Element, options: GrabAllNodeOptions): boolean {
    if (!options.contentFilter) return false;

    let parent = node.parentElement;
    while (parent) {
        if (getCachedContentFilterDecision(options.scanContext, parent, options.contentFilter) === 'skip-self'
            && !isShareSkipOutsideBranch(parent, node)) {
            return true;
        }
        parent = parent.parentElement;
    }

    return false;
}

export function isStrongReadableLeaf(node: Element, scanContext?: ScanContext): boolean {
    const tag = node.tagName.toLowerCase();
    if (!['p', 'li', 'blockquote', 'figcaption'].includes(tag)) return false;

    const evidence = getCachedProseEvidence(scanContext, node);
    return evidence.strength === 'strong' && evidence.isParagraphLike;
}

// 检查是否应该跳过节点
function shouldSkipNode(node: Element, tag: string): boolean {
    // 1. 判断标签是否在 skipSet 内
    // 2. 检查是否具有 notranslate 类
    // 3. 判断节点是否可编辑
    // 4. 判断文本是否过长
    // 5. 判断文本是否为纯数字或标准数字格式（仅当节点内容几乎全是数字时才跳过）
    // 6. 判断文本是否为 JSON 格式数据
    return skipSet.has(tag) ||
        node.classList?.contains('notranslate') ||
        node.getAttribute?.('translate') === 'no' ||
        (node instanceof HTMLElement && node.isContentEditable) ||
        checkTextSize(node) ||
        isMainlyNumericContent(node) ||
        isJSONContent(node) ||
        skipAriaRoles.has(node.getAttribute('role') ?? '');
}

function findKnownEmbeddedReadableTarget(node: Element, tag: string, options: GrabAllNodeOptions): Element | false {
    if (tag !== 'astro-embed-tweet') return false;

    const blockquote = Array.from(node.children)
        .find(child => child.matches('blockquote.twitter-tweet'));
    if (!blockquote || !blockquote.querySelector('p')) return false;

    return grabNode(blockquote, {
        ...options,
        enableDirectTextRunWrapper: false
    });
}

// 检查文本是否为 JSON 格式数据（不应被翻译）
function isJSONContent(node: Element): boolean {
    const text = node.textContent?.trim();
    if (!text || text.length < 10) return false;
    // 检查文本是否以 { 或 [ 开头，且包含 JSON 键值对特征
    return (text.startsWith('{') || text.startsWith('[')) &&
        /"[a-zA-Z]+"[\s]*:/.test(text);
}

// 检查文本长度
function checkTextSize(node: Element): boolean {
    // 1. 若文本内容长度超过 3072
    // 2. 普通节点 outerHTML 长度超过 4096 时视为过长
    // 3. 语义文本块仅含内联内容时，忽略 CMS 元数据造成的 HTML 体积膨胀
    // 4. 少于3个字符
    const textLength = node.textContent?.length ?? 0;
    const hasOversizedMarkup = Boolean(node.outerHTML && node.outerHTML.length > 4096);
    return textLength > 3072 ||
        (hasOversizedMarkup && !isSemanticInlineTextBlock(node)) ||
        textLength < 3;
}

// 检查节点内容是否主要为数字
function isMainlyNumericContent(node: Element): boolean {
    if (!node || !node.textContent) return false;
    
    const text = getTranslatableText(node).trim();
    if (!text) return false;
    
    // 如果内容很短，且是纯数字格式，则跳过
    // 对于短文本，直接判断整体是否为数字格式
    if (text.length < 30 && isNumericContent(text)) return true;
    
    // 检查是否为用户名或用户ID格式
    if (isUserIdentifier(text)) return true;
    
    // 对于较长的内容，检查是否主要为数字格式
    // 处理节点可能含有多个文本子节点的情况
    // 这有助于更精确地识别混合内容中的数字部分
    const textNodes = [];
    const walker = document.createTreeWalker(
        node,
        NodeFilter.SHOW_TEXT,
        {
            acceptNode: (textNode: Node): number => {
                return isInsideNonTranslatableContent(textNode)
                    ? NodeFilter.FILTER_REJECT
                    : NodeFilter.FILTER_ACCEPT;
            }
        }
    );
    let textNode;
    while (textNode = walker.nextNode()) {
        const nodeText = textNode.textContent?.trim() || '';
        if (nodeText) {
            textNodes.push(nodeText);
        }
    }
    
    // 如果只有一个文本节点且为数字，则跳过翻译
    if (textNodes.length === 1 && isNumericContent(textNodes[0])) return true;
    
    // 如果所有文本节点都是数字，则跳过翻译
    // 这可能是表格中的数字列或者纯数字列表等
    if (textNodes.length > 0 && textNodes.every(t => isNumericContent(t))) return true;
    
    // 否则不跳过，允许翻译
    return false;
}

/**
 * 检查文本是否为用户标识符（用户名、ID等）
 */
function isUserIdentifier(text: string): boolean {
    if (!text || typeof text !== 'string') return false;
    
    const trimmedText = text.trim();
    
    // 检查是否为社交媒体用户名格式
    if (/^@\w+$/.test(trimmedText)) return true;  // Twitter格式：@username，不包含后续正文
    if (/^u\/\w+$/.test(trimmedText)) return true; // Reddit格式：u/username，不包含后续正文
    
    // 检查是否为x.com或twitter.com的ID格式
    if (/^id@https?:\/\/(x\.com|twitter\.com)\/[\w-]+\/status\/\d+/.test(trimmedText)) return true;
    
    // 检查是否包含"关注"相关内容
    if (/关注\s*@?\w+/.test(trimmedText) || /^Follow\s+@?[\w-]+$/i.test(trimmedText)) return true;
    
    // 特殊格式：带点击动作的用户名
    if (/点击.*\w+/.test(trimmedText) && trimmedText.length < 50) return true;
    
    return false;
}

/**
 * 检查文本是否为纯数字或标准数字格式
 * 
 * 识别以下数字格式：
 * 1. 整数 (例如: 12345, -123)
 * 2. 带千位分隔符的数字 (例如: 1,234,567)
 * 3. 数字范围 (例如: 1-100, 5~10)
 * 4. 小数 (例如: 3.14159)
 * 5. 百分比 (例如: 85%, -2.5%)
 * 6. 科学计数法 (例如: 1.23e+4)
 * 7. 货币金额 (例如: $123.45, €100)
 * 8. 常见日期格式 (例如: 2023-01-01, 01/01/2023)
 * 9. 时间格式 (例如: 13:45:30, 9:30)
 * 10. 版本号 (例如: 1.0.0, 2.3.5-beta)
 * 11. ID格式 (例如: id@x.com/user/status/123456789)
 * 12. 用户名格式 (例如: @username, gunsnrosesgirl3)
 * 13. #数字 格式的
 * 
 * 这些格式的数字和用户标识符通常不需要翻译，保持原样更有利于页面理解。
 */
export function isNumericContent(text: string): boolean {
    if (!text || typeof text !== 'string') return false;
    
    // 去除空白字符
    const trimmedText = text.trim();
    if (!trimmedText) return false;

    // 首先检查是否为用户标识符
    if (isUserIdentifier(trimmedText)) return true;

    // 检查是否为范围数字 (例如: 1-123, 1989 - 2026)
    if (/^\d+\s*[-~]\s*\d+$/.test(trimmedText)) return true;
    
    // 如果包含多个单词，则不视为纯数字内容
    if (/\s+/.test(trimmedText.replace(/[\d,.\-%+]/g, ''))) return false;
    
    // 检查是否为纯数字
    if (/^-?\d+$/.test(trimmedText)) return true;
    
    // 检查是否为标准数字格式：带逗号的数字 (例如: 1,234,567)
    if (/^-?(\d{1,3}(,\d{3})+)$/.test(trimmedText)) return true;
    
    // 检查是否为小数
    if (/^-?\d+\.\d+$/.test(trimmedText)) return true;
    
    // 检查是否为百分比
    if (/^-?\d+(\.\d+)?%$/.test(trimmedText)) return true;
    
    // 检查是否为科学计数法 (例如: 1.23e+4)
    if (/^-?\d+(\.\d+)?(e[-+]\d+)?$/i.test(trimmedText)) return true;
    
    // 检查是否为带货币符号的金额 (例如: $123.45, €123, ¥123)
    if (/^[$€¥£₹₽₩]?\s*-?\d+(,\d{3})*(\.\d+)?$/.test(trimmedText)) return true;
    
    // 检查是否为日期时间格式 (仅考虑常见的数字日期格式)
    // 匹配 YYYY-MM-DD, YYYY/MM/DD, DD-MM-YYYY, DD/MM/YYYY, MM-DD-YYYY, MM/DD/YYYY
    if (/^(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4}|\d{1,2}[-/]\d{1,2}[-/]\d{1,2})$/.test(trimmedText)) return true;
    
    // 匹配时间格式 HH:MM:SS, HH:MM
    if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(trimmedText)) return true;
    
    // 匹配版本号 (例如: 1.0.0, 2.3.5-beta)
    if (/^\d+(\.\d+){1,3}(-[a-zA-Z0-9]+)?$/.test(trimmedText)) return true;
    
    // 匹配社交媒体的ID格式
    if (/^id@https?:\/\/(x\.com|twitter\.com)\/[\w-]+\/status\/\d+/.test(trimmedText)) return true;
    
    // 匹配常见的数字ID格式
    if (/^ID[:：]?\s*\d+$/.test(trimmedText)) return true;
    if (/^No[\.:]?\s*\d+$/i.test(trimmedText)) return true;

    // #数字 格式的
    if (/^#[\d]+$/.test(trimmedText)) return true;

    return false;
}

// 检查是否为按钮
function isButton(node: Element, tag: string): boolean {
    // 1. 若当前标签就是 button
    // 2. 或者当前标签为 span 并且其父节点为 button，则视为按钮
    return tag === 'button' ||
        (tag === 'span' && node.parentElement?.tagName.toLowerCase() === 'button');
}

// 处理按钮翻译
function handleButtonTranslation(node: Element, options: GrabAllNodeOptions): false {
    if (node.textContent?.trim()) {
        if (isHTMLElementNode(node)) options.translateButtonText?.(node);
    }

    return false;
}

// 检查是否为内联元素
function isInlineElement(node: Element, tag: string): boolean {
    // 1. 判断是否在 inlineSet 中
    // 2. 判断是否文本节点
    // 3. 检查子元素中是否包含非内联元素
    return inlineSet.has(tag) ||
        node.nodeType === Node.TEXT_NODE ||
        detectChildMeta(node);
}

function isInlineOnlyReadableBlock(node: Element, tag: string, scanContext?: ScanContext): boolean {
    const isTableCell = tag === 'td' || tag === 'th';
    if (tag !== 'div' && !isTableCell) return false;
    // A list item may wrap a short explanation and protected inline code in a div;
    // a table cell may hold the same mix directly.
    // Select the whole explanation without making code itself translatable.
    if ((isTableCell || node.parentElement?.matches('li, dd')) && node.querySelector('code')
        && Array.from(node.childNodes).filter(child => child instanceof Text).map(child => child.textContent).join('').trim().length >= 3) {
        return Array.from(node.querySelectorAll('*')).every(child => {
            const childTag = child.tagName.toLowerCase();
            const role = child.getAttribute('role')?.toLowerCase() ?? '';
            const svgGraphic = child.namespaceURI === 'http://www.w3.org/2000/svg' && childTag !== 'foreignobject';
            return (childTag === 'code' || inlineSet.has(childTag) || svgGraphic)
                && !skipAriaRoles.has(role) && !['dialog', 'complementary', 'contentinfo'].includes(role)
                && !child.classList.contains('sr-only') && child.getAttribute(translatedAttr) !== 'true'
                && isSafeInlineRunElement(child, childTag, true);
        });
    }
    if (isTableCell) return false;
    return getCachedProseEvidence(scanContext, node).strength === 'strong'
        && isInlineOnlyElement(node);
}

function isInlineOnlyDirectTextBlock(node: Element, tag: string): boolean {
    if (!inlineOnlyTextBlockSet.has(tag)) return false;
    if (!isInlineOnlyElement(node)) return false;

    return getTranslatableText(node).trim().length >= 3;
}

// 查找可翻译的父节点
function findTranslatableParent(node: Node, options: GrabAllNodeOptions = {}): Element | false {
    // 1. 递归调用 grabNode 查找父节点是否可翻译
    // 2. 若父节点不可翻译，则返回当前节点
    const parentResult = grabNode(node.parentNode, options);
    return parentResult || (node instanceof Element ? node : false);
}

// 处理首行文本
function handleFirstLineText(node: Element, options: GrabAllNodeOptions): false {
    let child = node.firstChild;
    while (child) {
        if (child instanceof Text && child.textContent?.trim()) {
            const text = child.textContent;
            const trimmed = text.trim();
            if ((trimmed.startsWith('{') || trimmed.startsWith('[')) && /"[a-zA-Z]+"[\s]*:/.test(trimmed)) {
                return false;
            }
            options.translateFirstLineText?.(child, text);
            return false;
        }
        child = child.nextSibling;
    }
    return false;
}

// 检测子元素中是否包含指定标签以外的元素
function detectChildMeta(parent: Node): boolean {
    // 1. 逐个检查子节点
    // 2. 若发现非内联元素则返回 false；否则全部检查通过则返回 true
    let child = parent.firstChild;
    while (child) {
        if (child.nodeType === Node.ELEMENT_NODE && !inlineSet.has(child.nodeName.toLowerCase())) {
            return false;
        }
        child = child.nextSibling;
    }
    return true;
}

// 仅译文模式下获取 LLM 应当翻译的标准 HTML
export function LLMStandardHTML(node: Node): string {
    // 1. 初始化空字符串 text
    // 2. 遍历子节点
    // 3. 若为文本节点，拼接其文本内容
    // 4. 若为元素节点且在 inlineSet 中，拼接其 outerHTML
    // 5. 否则继续递归处理子节点
    let text = "";
    node.childNodes.forEach((child: ChildNode) => {
        if (child instanceof Text) {
            text += child.nodeValue;
        } else if (child instanceof Element) {
            if (isNonTranslatableContentElement(child)) return;

            if (inlineSet.has(child.tagName.toLowerCase())) {
                text += child.outerHTML;
            } else {
                text += LLMStandardHTML(child);
            }
        }
    });
    return text;
}

export function getTranslatableText(node: Node): string {
    if (node.nodeType === Node.COMMENT_NODE) return '';
    if (node instanceof Text) {
        return isInsideNonTranslatableContent(node) ? '' : node.nodeValue ?? '';
    }

    if (!(node instanceof Element)) return node.textContent ?? '';
    if (isNonTranslatableContentElement(node) || isExcludedFromTranslatableText(node)) return '';

    let text = '';
    const walker = document.createTreeWalker(
        node,
        NodeFilter.SHOW_TEXT,
        {
            acceptNode: (textNode: Node): number => {
                return isInsideNonTranslatableContent(textNode, node)
                    ? NodeFilter.FILTER_REJECT
                    : NodeFilter.FILTER_ACCEPT;
            }
        }
    );

    let currentNode: Node | null;
    while (currentNode = walker.nextNode()) {
        text += currentNode.nodeValue ?? '';
    }

    return text;
}

export function getTranslatableHTML(node: Element): string {
    const clone = node.cloneNode(true) as Element;
    clone.querySelectorAll(nonTranslatableContentSelector).forEach(element => element.remove());
    return clone.innerHTML;
}

function isNonTranslatableContentElement(node: Element): boolean {
    return node.matches(nonTranslatableContentSelector);
}

function isInsideNonTranslatableContent(node: Node, boundary?: Element): boolean {
    let current = node.parentElement;
    while (current) {
        if (isNonTranslatableContentElement(current) || isExcludedFromTranslatableText(current)) return true;
        if (current === boundary) return false;
        current = current.parentElement;
    }
    return false;
}

export function isExcludedFromTranslatableText(node: Element): boolean {
    const exclude = textExcludeCompatFn[getMainDomain(location.href)];
    return Boolean(exclude?.(node));
}

export function removeExcludedTranslatableTextContent(root: Element): void {
    Array.from(root.querySelectorAll<Element>('*'))
        .filter(isExcludedFromTranslatableText)
        .forEach(node => node.remove());
}

export function hasExcludedTranslatableTextBoundary(parent: Element, child: Element): boolean {
    let current: Element | null = child;
    while (current && current !== parent) {
        if (isExcludedFromTranslatableText(current)) return true;
        current = current.parentElement;
    }
    return false;
}

export function beautyHTML(text: string): string {
    const normalized = replaceSensitiveWords(text);
    try {
        const template = document.createElement('template');
        template.innerHTML = normalized;
        return Array.from(template.content.childNodes)
            .flatMap(node => formatHTMLNode(node, 0))
            .join('\n');
    } catch (_) {
        return normalized;
    }
}

function formatHTMLNode(node: Node, depth: number): string[] {
    const indent = '    '.repeat(depth);
    if (!(node instanceof Element)) {
        const serialized = serializeHTMLNode(node);
        return serialized.trim() ? [`${indent}${serialized.trim()}`] : [];
    }

    const hasBlockChild = Array.from(node.children)
        .some(child => !formatInlineTags.has(child.tagName.toLowerCase()));
    if (!hasBlockChild) return [`${indent}${node.outerHTML}`];

    const openingTag = node.outerHTML.slice(0, node.outerHTML.indexOf('>') + 1);
    const tagName = node.namespaceURI === 'http://www.w3.org/2000/svg'
        ? node.tagName
        : node.tagName.toLowerCase();
    const lines = [`${indent}${openingTag}`];
    let inlineBuffer = '';

    const flushInlineBuffer = () => {
        const value = inlineBuffer.trim();
        if (value) lines.push(`${'    '.repeat(depth + 1)}${value}`);
        inlineBuffer = '';
    };

    node.childNodes.forEach(child => {
        if (child instanceof Element && !formatInlineTags.has(child.tagName.toLowerCase())) {
            flushInlineBuffer();
            lines.push(...formatHTMLNode(child, depth + 1));
        } else {
            inlineBuffer += serializeHTMLNode(child);
        }
    });
    flushInlineBuffer();
    lines.push(`${indent}</${tagName}>`);
    return lines;
}

const formatInlineTags = new Set([
    ...inlineSet,
    'code', 'kbd', 'samp', 'var', 'label', 'button', 'input', 'textarea', 'select'
]);

function serializeHTMLNode(node: Node): string {
    if (node instanceof Element) return node.outerHTML;
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue ?? '';
    return new XMLSerializer().serializeToString(node);
}

// 替换 svg 标签中的一些大小写敏感的词（html 不区分大小写，但 svg 标签区分大小写）
function replaceSensitiveWords(text: string): string {
    // 1. 使用正则匹配大小写敏感词
    // 2. 逐个替换为正确大小写形式
    return text.replace(/viewbox|preserveaspectratio|clippathunits|gradienttransform|patterncontentunits|lineargradient|clippath/gi, (match) => {
        switch (match.toLowerCase()) {
            case 'viewbox':
                return 'viewBox';
            case 'preserveaspectratio':
                return 'preserveAspectRatio';
            case 'clippathunits':
                return 'clipPathUnits';
            case 'gradienttransform':
                return 'gradientTransform';
            case 'patterncontentunits':
                return 'patternContentUnits';
            case 'lineargradient':
                return 'linearGradient';
            case 'clippath':
                return 'clipPath';
            default:
                return match;
        }
    });
}

// 移除特定样式
type MutableStyleDeclaration = CSSStyleDeclaration & Record<string, string | number | null | undefined>;

export function checkAndRemoveStyle(node: HTMLElement, styleProperty: string) {
    // 1. 若节点存在样式且对应属性不为 undefined，则清空该属性
    const style = node.style as MutableStyleDeclaration;
    if (style[styleProperty] !== undefined) {
        style[styleProperty] = '';
    }
}

// 移除截断样式
export function smashTruncationStyle(node: HTMLElement) {
    // 1. 先调用 checkAndRemoveStyle 移除 webkitLineClamp 属性
    // 2. 将节点的相关样式设为 'unset'
    checkAndRemoveStyle(node, 'webkitLineClamp');
    node.style.webkitLineClamp = 'unset';
    node.style.maxHeight = 'unset';
}
