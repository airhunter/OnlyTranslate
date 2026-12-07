import { isElementVisible, isElementSelfHidden } from '@/entrypoints/utils/domVisibility';
import {
    getProseEvidence,
    getStructuralHint,
    hasSentencePunctuation,
    MAX_INTERACTIVE_DENSITY,
    PROSE_TEXT_MIN,
    type ProseEvidence
} from '@/entrypoints/utils/proseSignals';

const NOISE_TAGS = new Set(['nav', 'aside', 'footer', 'form']);
const NOISE_ROLES = new Set(['navigation', 'complementary', 'contentinfo']);

const SHARE_PATTERN = /\b(share|social|facebook|linkedin|twitter|x-platform|x platform|x\.com|medium|youtube|instagram|threads|mastodon|bluesky)\b/i;
const SOCIAL_LINK_PATTERN = /\b(facebook\.com|linkedin\.com|twitter\.com|x\.com|medium\.com|youtube\.com|youtu\.be|instagram\.com|threads\.net|mastodon\.social|bsky\.app)\b/i;
const TAG_PATTERN = /\b(tag|tags|topic|topics|category|categories|taxonomy|pill|chip)\b/i;
const PROMO_PATTERN = /\b(subscribe|newsletter|promo|promotion|sponsor|sponsored|ad|ads|advert|advertisement|advertising|write for|submit|author program|payment program|membership|sign up|join|contribute)\b/i;
const RELATED_PATTERN = /\b(related|recommend|recommended|more from|read next)\b/i;
const WEAK_RELATED_PATTERN = /\b(popular|trending)\b/i;
const PROMOTIONAL_ACTION_PATTERN = /\b(?:buy now|shop now|order now|start (?:your |a )?free trial|claim (?:your |the )?(?:offer|discount)|subscribe|sponsor|sign up|sign in|log in|join (?:our |the )?(?:newsletter|mailing list))\b/i;
export const NEWSLETTER_INVITATION_PATTERN = /\b(?:subscribe|sign up|join)\b[^.!?]{0,45}\b(?:newsletter|mailing list)\b/i;
const AUTHOR_PATTERN = /\b(written by|see all from|byline|author-card|author card|author)\b/i;
export type ContentFilterDecision = 'keep' | 'skip-self' | 'skip-subtree';

// getBlockMetrics 对每个元素都要做多次全子树 querySelectorAll，并对每个段落级后代再算一次 prose evidence，
// 单次调用就是 O(子树) ~ O(子树²)。而 hasContentFilterSkipSelfAncestor / findDirectTextRunTarget 会为每个候选节点
// 一路回溯到根，逐个祖先触发 getContentFilterDecision，等于把整棵树的 block metrics 反复重算。
// 在 docs.devin.ai/changelog 这类长文档（数千节点）上这会退化成超线性，直接把主线程冻死数分钟。
// 这些信号都是元素结构的纯函数，在一次扫描内 DOM 基本稳定，因此按元素做记忆化即可把总开销压回线性。
let blockMetricsCache = new WeakMap<Element, BlockMetrics>();
let proseEvidenceCache = new WeakMap<Element, ProseEvidence>();
let normalizedTextCache = new WeakMap<Element, string>();
let visibleControlTextCache = new WeakMap<Element, string>();
let controlVisibilityCache = new WeakMap<Element, boolean>();

function getCachedProseEvidence(element: Element): ProseEvidence {
    const cached = proseEvidenceCache.get(element);
    if (cached) return cached;
    const evidence = getProseEvidence(element);
    proseEvidenceCache.set(element, evidence);
    return evidence;
}

// 与 scanContext.invalidateScanCache 对齐：当某个元素子树发生变化、需要重新扫描时，
// 必须同步清掉这里的按元素缓存，否则动态重扫会读到过期的 block metrics。
export function invalidateContentFilterCache(element?: Element): void {
    if (!element) {
        blockMetricsCache = new WeakMap();
        proseEvidenceCache = new WeakMap();
        normalizedTextCache = new WeakMap();
        visibleControlTextCache = new WeakMap();
        controlVisibilityCache = new WeakMap();
        return;
    }
    blockMetricsCache.delete(element);
    proseEvidenceCache.delete(element);
    normalizedTextCache.delete(element);
    visibleControlTextCache.delete(element);
    controlVisibilityCache.delete(element);
}

interface BlockMetrics {
    text: string;
    textLength: number;
    linkDensity: number;
    linkCount: number;
    buttonCount: number;
    visibleButtonCount: number;
    shortInteractiveCount: number;
    interactiveSignalText: string;
    hasPromotionalAction: boolean;
    longParagraphCount: number;
    hasCodeOrTable: boolean;
    hasSocialLinks: boolean;
    proseEvidence: ProseEvidence;
}

export function getContentFilterDecision(element: Element): ContentFilterDecision {
    const tag = element.tagName.toLowerCase();
    if (NOISE_TAGS.has(tag)) return 'skip-subtree';

    const role = element.getAttribute('role')?.toLowerCase();
    if (role && NOISE_ROLES.has(role)) return 'skip-subtree';

    const metrics = getBlockMetrics(element);
    if (metrics.textLength === 0) return 'keep';

    const structuralHint = getElementStructuralSignalText(element);
    const hint = structuralHint;

    if (isShareBlock(element, hint, metrics)) return 'skip-self';
    if (isTagCluster(element, hint, metrics)) return 'skip-self';
    if (isAuthorOrBylineBlock(hint, metrics)) return 'skip-self';
    if (isPromoOrCtaBlock(element, hint, metrics)) return 'skip-self';
    if (isRelatedBlock(element, hint, structuralHint, metrics)) return 'skip-self';

    return 'keep';
}

export function shouldSkipContentBlock(element: Element): boolean {
    return getContentFilterDecision(element) !== 'keep';
}

export function hasPromotionalCallToAction(element: Element): boolean {
    const metrics = getBlockMetrics(element);
    return metrics.hasPromotionalAction
        || (metrics.visibleButtonCount > 0 && /\b(?:newsletter|mailing list)\b/i.test(getVisibleControlText(element)))
        || Array.from(element.querySelectorAll('input[type="email"]')).some(isControlVisible);
}

// The concrete controls behind a promotional call to action. Region-wide newsletter
// wording is not attributed to one control, so it is not returned here.
export function getPromotionalCallToActions(element: Element): Element[] {
    return [
        ...Array.from(element.querySelectorAll(INTERACTIVE_CONTROL_SELECTOR)).filter(isPromotionalActionControl),
        ...Array.from(element.querySelectorAll('input[type="email"]')).filter(isControlVisible)
    ];
}

const INTERACTIVE_CONTROL_SELECTOR = 'a, button, [role="button"], input[type="button"], input[type="submit"]';

function isPromotionalActionControl(item: Element): boolean {
    const text = getVisibleControlText(item);
    return PROMOTIONAL_ACTION_PATTERN.test(text) || NEWSLETTER_INVITATION_PATTERN.test(text) || /^(?:donate|donate now)$/i.test(text);
}

function isShareBlock(element: Element, hint: string, metrics: BlockMetrics): boolean {
    if (isReadableParagraphLeaf(element, metrics)) return false;
    if (isReadableGeneratedDirectTextTarget(element, metrics)) return false;
    const hasShareSignal = SHARE_PATTERN.test(hint)
        || SHARE_PATTERN.test(metrics.interactiveSignalText)
        || metrics.hasSocialLinks;
    if (!hasShareSignal) return false;
    // 真正的分享条是紧凑的交互控件；若容器内含有可读段落/列表正文，则它是内容区而非分享控件。
    // 否则像 docs.devin.ai/changelog 这种短文档：整页内容区因为夹带一个社交链接 + 大量版本徽章/下载按钮、
    // 且无长段落（longParagraphCount=0），会被整体误判为分享块 skip-self，导致正文被大面积漏翻。
    if (hasReadableParagraphDescendant(element)) return false;
    if (
        metrics.proseEvidence.strength === 'strong'
        && !SHARE_PATTERN.test(metrics.interactiveSignalText)
        && !metrics.hasSocialLinks
    ) {
        return false;
    }
    if (metrics.buttonCount > 0 && metrics.shortInteractiveCount > 0 && metrics.longParagraphCount <= 1) return true;
    return metrics.longParagraphCount === 0
        && (metrics.hasSocialLinks || metrics.linkCount > 0 || metrics.buttonCount > 0 || metrics.shortInteractiveCount > 0);
}

function isReadableGeneratedDirectTextTarget(element: Element, metrics: BlockMetrics): boolean {
    if (element.getAttribute('data-fr-direct-text-target') !== 'true') return false;
    if (metrics.buttonCount > 0 || metrics.textLength < PROSE_TEXT_MIN) return false;
    if (metrics.linkDensity >= MAX_INTERACTIVE_DENSITY) return false;
    return hasSentencePunctuation(metrics.text);
}

function hasReadableParagraphDescendant(element: Element): boolean {
    return Array.from(element.querySelectorAll('p, blockquote, li, figcaption'))
        .some(item => isReadableParagraphLeaf(item, getBlockMetrics(item)));
}

// A share skip proven by concrete links/controls belongs to the branch holding them;
// a container that declares a share purpose in its structural hint still covers its whole subtree.
// Outer containers inherit the same evidence, so the split is judged at the closest such container.
export function isShareSkipOutsideBranch(ancestor: Element, node: Element): boolean {
    if (ancestor === node || !ancestor.contains(node) || !isLocatedShareBlock(ancestor)) return false;
    let branch = node;
    for (let parent = node.parentElement; parent; branch = parent, parent = parent.parentElement) {
        if (isLocatedShareBlock(parent)) return !hasShareEvidence(branch);
        if (parent === ancestor) break;
    }
    return false;
}

function isLocatedShareBlock(element: Element): boolean {
    const hint = getElementStructuralSignalText(element);
    return !SHARE_PATTERN.test(hint) && isShareBlock(element, hint, getBlockMetrics(element));
}

function hasShareEvidence(element: Element): boolean {
    return [element, ...Array.from(element.querySelectorAll(INTERACTIVE_CONTROL_SELECTOR))]
        .some(control => control.matches(INTERACTIVE_CONTROL_SELECTOR) && (SHARE_PATTERN.test(getNormalizedText(control))
            || (control.matches('a') && SOCIAL_LINK_PATTERN.test(control.getAttribute('href') ?? ''))));
}

function isTagCluster(element: Element, hint: string, metrics: BlockMetrics): boolean {
    if (isNestedListItem(element)) return false;
    if (metrics.longParagraphCount > 0 || metrics.hasCodeOrTable) return false;
    if (metrics.linkCount < 3 && metrics.shortInteractiveCount < 3) return false;

    const hasTagHint = TAG_PATTERN.test(hint);
    // 简短内容页的标题、作者链接和操作按钮也会形成高链接密度，不能据此当作标签列表。
    if (!hasTagHint
        && element.matches('html, body, main, article, [role="main"], [role="article"]')
        && element.querySelector('h1, [role="heading"][aria-level="1"]')) return false;
    const looksLikePills = metrics.shortInteractiveCount >= 3
        && metrics.textLength <= 220
        && metrics.linkDensity >= 0.45;

    return hasTagHint || looksLikePills;
}

function isNestedListItem(element: Element): boolean {
    const tag = element.tagName.toLowerCase();
    if ((tag === 'ul' || tag === 'ol') && element.parentElement?.tagName.toLowerCase() === 'li') return true;
    if (tag !== 'li') return false;

    return Array.from(element.children).some(child => {
        const childTag = child.tagName.toLowerCase();
        return childTag === 'ul' || childTag === 'ol';
    });
}

function isPromoOrCtaBlock(element: Element, hint: string, metrics: BlockMetrics): boolean {
    if (!PROMO_PATTERN.test(hint)) return false;
    if (metrics.hasCodeOrTable) return false;
    if (isReadableParagraphLeaf(element, metrics)) return false;

    const hasAction = metrics.linkCount > 0 || metrics.buttonCount > 0;
    const hasReadableArticleShape = metrics.longParagraphCount >= 2 && metrics.linkDensity < 0.45;

    if (!hasAction) return false;
    if (hasReadableArticleShape) return false;

    return true;
}

function isAuthorOrBylineBlock(hint: string, metrics: BlockMetrics): boolean {
    if (!AUTHOR_PATTERN.test(hint)) return false;
    if (metrics.longParagraphCount > 0 || metrics.hasCodeOrTable) return false;

    return metrics.textLength <= 260
        || metrics.linkCount > 0
        || metrics.buttonCount > 0
        || metrics.shortInteractiveCount > 0;
}

function isRelatedBlock(element: Element, hint: string, structuralHint: string, metrics: BlockMetrics): boolean {
    const hasStrongRelatedSignal = RELATED_PATTERN.test(hint);
    const hasWeakRelatedSignal = WEAK_RELATED_PATTERN.test(hint);
    if (!hasStrongRelatedSignal && !hasWeakRelatedSignal) return false;
    if (
        hasWeakRelatedSignal
        && !hasStrongRelatedSignal
        && !WEAK_RELATED_PATTERN.test(structuralHint)
        && isReadableParagraphLeaf(element, metrics)
    ) {
        return false;
    }
    if (metrics.longParagraphCount >= 2 && metrics.linkDensity < 0.45) return false;

    return metrics.linkCount > 0 || metrics.shortInteractiveCount > 0;
}

function isReadableParagraphLeaf(element: Element, metrics: BlockMetrics): boolean {
    return metrics.proseEvidence.strength === 'strong'
        && metrics.proseEvidence.isParagraphLike;
}

function getBlockMetrics(element: Element): BlockMetrics {
    const cached = blockMetricsCache.get(element);
    if (cached) return cached;

    const metrics = computeBlockMetrics(element);
    blockMetricsCache.set(element, metrics);
    return metrics;
}

function computeBlockMetrics(element: Element): BlockMetrics {
    const text = getNormalizedText(element);
    const proseEvidence = getCachedProseEvidence(element);
    const textLength = text.length;
    const links = Array.from(element.querySelectorAll('a'));
    const buttons = Array.from(element.querySelectorAll('button, [role="button"], input[type="button"], input[type="submit"]'));
    const interactive = [...links, ...buttons];

    const linkTextLength = links.reduce((sum, link) => sum + getNormalizedText(link).length, 0);
    const shortInteractiveCount = interactive.filter((item) => {
        const itemText = getNormalizedText(item);
        return itemText.length > 0 && itemText.length <= 32;
    }).length;
    const interactiveSignalText = interactive
        .map(item => getNormalizedText(item))
        .join(' ');

    const paragraphLikeBlocks = [
        ...(proseEvidence.strength === 'strong' && proseEvidence.isParagraphLike ? [element] : []),
        ...Array.from(element.querySelectorAll('p, blockquote, figcaption, div'))
            .filter(item => {
                const evidence = getCachedProseEvidence(item);
                return evidence.strength === 'strong' && evidence.isParagraphLike;
            })
    ];
    const longParagraphCount = paragraphLikeBlocks
        .filter((item) => getNormalizedText(item).length >= 80).length;

    return {
        text,
        textLength,
        linkDensity: textLength > 0 ? linkTextLength / textLength : 0,
        linkCount: links.length,
        buttonCount: buttons.length,
        visibleButtonCount: buttons.filter(isControlVisible).length,
        shortInteractiveCount,
        interactiveSignalText,
        // Complete donation action labels are control evidence; ordinary prose
        // and informational links such as "How to donate" are not.
        hasPromotionalAction: interactive.some(isPromotionalActionControl),
        longParagraphCount,
        hasCodeOrTable: element.querySelector('pre, code, table') !== null,
        hasSocialLinks: links.some(link => SOCIAL_LINK_PATTERN.test(link.getAttribute('href') ?? '')),
        proseEvidence
    };
}

function getElementStructuralSignalText(element: Element): string {
    return getStructuralHint(element);
}

function getNormalizedText(element: Element): string {
    const cached = normalizedTextCache.get(element);
    if (cached !== undefined) return cached;
    const text = element.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    normalizedTextCache.set(element, text);
    return text;
}

// Preserve one control's rendered label across formatting, exclude hidden content,
// and never join text from separate controls into an invented action.
function getVisibleControlText(element: Element): string {
    const cached = visibleControlTextCache.get(element);
    if (cached !== undefined) return cached;
    if (!isControlVisible(element)) { visibleControlTextCache.set(element, ''); return ''; }
    const parts: string[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
        acceptNode: node => node instanceof Element
            ? isElementSelfHidden(node) || node.matches('script, style, noscript, template, iframe') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP
            : NodeFilter.FILTER_ACCEPT
    });
    let child: Node | null;
    while (child = walker.nextNode()) parts.push(child.textContent ?? '');
    const text = parts.join('').replace(/\s+/g, ' ').trim();
    visibleControlTextCache.set(element, text);
    return text;
}

function isControlVisible(element: Element): boolean {
    const cached = controlVisibilityCache.get(element);
    if (cached !== undefined) return cached;
    const visible = isElementVisible(element);
    controlVisibilityCache.set(element, visible);
    return visible;
}
