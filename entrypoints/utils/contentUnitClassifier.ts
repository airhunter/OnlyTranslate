import { withPageTranslateOverride } from '@/entrypoints/utils/pageTranslateOptOut';
import { isElementVisible } from '@/entrypoints/utils/domVisibility';
import {
    getCachedContentUnitDecision,
    isLikelyReadingCandidate,
    isObviousUiSubtree,
    markScannedElement,
    markSkippedSubtree,
    tryUseScanBudget,
    type ScanBudgetKind,
    type ScanContext
} from '@/entrypoints/main/translationTarget/scanContext';
import {
    getProseEvidence,
    getStructuralHint,
    MAX_INTERACTIVE_DENSITY,
    type ProseEvidence
} from '@/entrypoints/utils/proseSignals';

export type ContentUnitKind =
    | 'title'
    | 'subtitle'
    | 'content-card'
    | 'forum-topic'
    | 'forum-excerpt'
    | 'metadata'
    | 'ui'
    | 'noise';

export type ContentUnitAction = 'allow' | 'skip' | 'neutral';

export interface ContentUnitDecision {
    action: ContentUnitAction;
    kind?: ContentUnitKind;
    confidence: number;
    reasons: string[];
    documentTitle?: boolean;
    requiresReadingContext?: boolean;
}

interface UnitMetrics {
    text: string;
    textLength: number;
    linkDensity: number;
    linkCount: number;
    buttonCount: number;
    interactiveSignalText: string;
    childTextBlockCount: number;
    hasReadableSentence: boolean;
    proseEvidence: ProseEvidence;
}

interface CollectReadingUnitsOptions {
    scanContext?: ScanContext;
    scanBudget?: ScanBudgetKind;
    candidateOnly?: boolean;
    pruneUiSubtrees?: boolean;
    includeRoot?: boolean;
    isExtraCandidate?: (element: Element) => boolean;
    selectReadingBlock?: (element: Element) => Element[] | undefined;
    coveredTargets?: ReadonlySet<Element>;
}

const READABLE_CONTAINER_PATTERN = /\b(article|content|story|post|body|entry|main|prose|markdown|readme|docs?|document)\b/i;
const TITLE_PATTERN = /\b(title|headline|heading|subject)\b/i;
const SUBTITLE_PATTERN = /\b(subtitle|sub-title|dek|standfirst|lead|summary|description|teaser|subhead|sub-head)\b/i;
const CARD_PATTERN = /\b(card|note|insight|callout|stage|step|flow|pipeline|panel|box|definition|warning|tip)\b/i;
const INTRO_CARD_PATTERN = /\b(welcome|intro|introduction|notice|announcement|message|alert|banner)\b/i;
const FORUM_TOPIC_PATTERN = /\b(topic|thread|discussion|post-title|raw-topic-link)\b/i;
const UI_PATTERN = /\b(nav|menu|toolbar|button|control|tab|tabs|dropdown|sidebar|side-bar|rail|login|sign|search|filter|sort|breadcrumb)\b/i;
const NOISE_PATTERN = /\b(share|social|subscribe|newsletter|sponsor|sponsored|ad|ads|advert|advertisement|advertising|promo|related|recommend|popular|trending|author-card)\b/i;
const META_PATTERN = /\b(meta|metadata|filename|file-name|information|informations|attachment|lightbox|caption-title|badge|tag|tags|category|categories|replies|views|activity|avatar|time|date|age|score|count|stats?)\b/i;
const STAT_TEXT_PATTERN = /^(replies|views|activity|latest|hot|categories|docs|tags|topics|users?|likes?|votes?|share|reply|more|sign up|log in)$/i;
const FILE_META_TEXT_PATTERN = /^(?:\d+\s*[x×]\s*\d+|\d+(?:\.\d+)?\s*(?:kb|mb|gb))$/i;

export function classifyContentUnit(element: Element, allowedPageTranslateRoot?: Element): ContentUnitDecision {
    const metrics = getUnitMetrics(element);
    if (metrics.textLength === 0) return neutral('empty');

    if (isStructuralUi(element, metrics, allowedPageTranslateRoot)) return skip('ui', 0.98, 'structural-ui');
    if (metrics.proseEvidence.strength !== 'strong' && isMetadataElement(element, metrics)) return skip('metadata', 0.92, 'metadata-signal');
    if (isNoiseElement(element, metrics)) return skip('noise', 0.9, 'noise-signal');
    if (metrics.proseEvidence.strength !== 'strong' && metrics.textLength < 80
        && UI_PATTERN.test(getStructuralHint(element))) {
        return { ...skip('ui', 0.98, 'weak-ui-name'), requiresReadingContext: true };
    }
    if (isDocumentTitleHeading(element, metrics)) return { ...allow('title', 0.95, 'document-title-heading'), documentTitle: true };

    const forumTopicScore = scoreForumTopic(element, metrics);
    if (forumTopicScore >= 6) {
        return allow('forum-topic', Math.min(0.96, forumTopicScore / 10), 'forum-topic-score');
    }

    const forumExcerptScore = scoreForumExcerpt(element, metrics);
    if (forumExcerptScore >= 6) {
        return allow('forum-excerpt', Math.min(0.94, forumExcerptScore / 10), 'forum-excerpt-score');
    }

    const titleScore = scoreTitle(element, metrics);
    if (titleScore >= 7) {
        return allow('title', Math.min(0.98, titleScore / 10), 'title-score');
    }

    const subtitleScore = scoreSubtitle(element, metrics);
    if (subtitleScore >= 6) {
        return allow('subtitle', Math.min(0.95, subtitleScore / 10), 'subtitle-score');
    }

    if (titleScore >= 6) {
        return allow('title', Math.min(0.98, titleScore / 10), 'title-score');
    }

    const cardScore = scoreContentCard(element, metrics);
    if (cardScore >= 7) {
        return allow('content-card', Math.min(0.94, cardScore / 11), 'content-card-score');
    }

    return neutral('no-strong-signal');
}

export function collectHighConfidenceReadingUnits(
    root: ParentNode = document.body,
    options: CollectReadingUnitsOptions = {}
): Element[] {
    const result: Element[] = [];

    for (const element of iterateReadingUnitCandidates(root, options)) {
        const covered = result.some(parent => parent.contains(element));
        if (covered && !options.isExtraCandidate?.(element)) continue;

        if (!tryUseScanBudget(options.scanContext, options.scanBudget)) {
            // Count the disjoint unvisited roots, without walking their descendants.
            let deferred = 1;
            for (let current: Element | null = element; current && current !== root; current = current.parentElement) {
                for (let sibling = current.nextElementSibling; sibling; sibling = sibling.nextElementSibling) deferred++;
                if (current.parentNode === root) break;
            }
            if (options.scanContext) options.scanContext.stats.budgetDeferredReadingSubtrees += deferred;
            break;
        }

        const readingBlock = options.selectReadingBlock?.(element);
        if (readingBlock) {
            result.push(...readingBlock.filter(target => !result.includes(target)));
            continue;
        }
        if (covered) continue;

        const decision = getCachedContentUnitDecision(options.scanContext, element, classifyContentUnit);
        if (decision.action === 'skip') continue;
        if (decision.action !== 'allow' || decision.confidence < 0.72) continue;

        result.push(element);
    }

    return result;
}

function* iterateReadingUnitCandidates(
    root: ParentNode,
    options: CollectReadingUnitsOptions
): Generator<Element> {
    if (root instanceof Element && options.coveredTargets?.has(root)) return;
    if (options.includeRoot !== false && root instanceof Element && shouldVisitReadingCandidate(root, options)) {
        yield root;
    }

    const walker = document.createTreeWalker(
        root,
        NodeFilter.SHOW_ELEMENT,
        {
            acceptNode: (node) => {
                if (!(node instanceof Element)) return NodeFilter.FILTER_SKIP;
                markScannedElement(options.scanContext);

                if (options.coveredTargets?.has(node)) return NodeFilter.FILTER_REJECT;

                if (options.pruneUiSubtrees && isObviousUiSubtree(options.scanContext, node)) {
                    markSkippedSubtree(options.scanContext);
                    return NodeFilter.FILTER_REJECT;
                }

                return shouldVisitReadingCandidate(node, options)
                    ? NodeFilter.FILTER_ACCEPT
                    : NodeFilter.FILTER_SKIP;
            }
        }
    );

    let current: Node | null;
    while (current = walker.nextNode()) {
        if (current instanceof Element) yield current;
    }
}

function shouldVisitReadingCandidate(element: Element, options: CollectReadingUnitsOptions): boolean {
    if (!options.candidateOnly) return true;
    return isLikelyReadingCandidate(element) || Boolean(options.isExtraCandidate?.(element));
}

function isDocumentTitleHeading(element: Element, metrics: UnitMetrics): boolean {
    const primary = element.matches(PRIMARY_HEADING_SELECTOR);
    if (!primary && !element.matches(SECONDARY_HEADING_SELECTOR)) return false;
    if (!looksLikeTitleText(metrics.text)) return false;
    if (metrics.buttonCount || metrics.linkCount > 1) return false;
    if (!matchesDocumentTitle(element.ownerDocument, metrics.text)) return false;
    return primary || isFallbackDocumentTitleHeading(element);
}

const PRIMARY_HEADING_SELECTOR = 'h1, [role="heading"][aria-level="1"]';
const SECONDARY_HEADING_SELECTOR = 'h2, [role="heading"][aria-level="2"]';

function matchesDocumentTitle(doc: Document, text: string): boolean {
    const title = doc.title.replace(/\s+/g, ' ').trim().toLowerCase();
    const normalized = text.toLowerCase();
    return normalized !== '' && (title === normalized || title.startsWith(normalized + ' '));
}

// 结果依赖整页的一级标题和其他二级标题，扫描缓存需要对这类节点重新判定。
export function isDocumentTitleFallbackCandidate(element: Element): boolean {
    return element.matches(SECONDARY_HEADING_SELECTOR)
        && matchesDocumentTitle(element.ownerDocument, getNormalizedText(element));
}

// 部分博客模板没有 h1，而是用与 <title> 一致的 h2 作文章标题。
// 只有页面没有可见一级标题时才回退，并且只认第一个匹配的可见 h2；指向首页的标题通常是站点名。
function isFallbackDocumentTitleHeading(element: Element): boolean {
    const doc = element.ownerDocument;
    if (Array.from(doc.querySelectorAll(PRIMARY_HEADING_SELECTOR)).some(heading => isElementVisible(heading))) return false;
    if (Array.from(element.querySelectorAll<HTMLAnchorElement>('a[href]')).some(isHomeLink)) return false;
    const first = Array.from(doc.querySelectorAll(SECONDARY_HEADING_SELECTOR)).find(heading =>
        matchesDocumentTitle(doc, getNormalizedText(heading)) && isElementVisible(heading));
    return first === element;
}

function isHomeLink(link: HTMLAnchorElement): boolean {
    try {
        const base = link.ownerDocument.baseURI;
        const url = new URL(link.getAttribute('href') ?? '', base);
        return url.origin === new URL(base).origin && url.pathname === '/';
    } catch {
        return false;
    }
}

function scoreTitle(element: Element, metrics: UnitMetrics): number {
    if (!looksLikeTitleText(metrics.text)) return 0;

    const tag = element.tagName.toLowerCase();
    const hint = getStructuralHint(element);
    let score = 0;

    if (/^h[12]$/.test(tag)) score += 4;
    if (tag === 'h3') score += 2;
    if (element.getAttribute('role') === 'heading') {
        const level = Number(element.getAttribute('aria-level') ?? '0');
        if (level === 1 || level === 2) score += 4;
        else if (level === 3) score += 2;
    }
    if (TITLE_PATTERN.test(hint)) score += 2;
    if (isInReadableContainer(element)) score += 1.5;
    if (hasNearbyReadableText(element)) score += 2;
    if (isEarlyInContainer(element)) score += 1;

    const isPrimaryHeading = isLinkedPrimaryHeading(element, metrics);
    if (isPrimaryHeading) score += 1;
    score -= getUiPenalty(element, metrics);
    score -= metrics.linkDensity > 0.4 && !isPrimaryHeading ? 2 : 0;

    return score;
}

function isLinkedPrimaryHeading(element: Element, metrics: UnitMetrics): boolean {
    if (!element.matches('h1, [role="heading"][aria-level="1"]')) return false;
    if (metrics.linkCount !== 1 || metrics.linkDensity < 0.85) return false;

    const link = element.firstElementChild;
    if (!link?.matches('a[href]') || element.children.length !== 1) return false;
    if (getNormalizedText(link) !== metrics.text) return false;

    const container = element.closest('article, [role="article"], main, [role="main"]');
    if (!container) return false;

    // 页面唯一的一级标题不依赖评论长度；article 内的标题仍需正文证据，避免提升文章卡片。
    if (container.matches('main, [role="main"]')) {
        return container.querySelectorAll('h1, [role="heading"][aria-level="1"]').length === 1;
    }

    const substantialParagraphs = Array.from(container.querySelectorAll('p, blockquote'))
        .filter(paragraph => getNormalizedText(paragraph).length >= 80);
    return substantialParagraphs.length >= 2;
}

function scoreSubtitle(element: Element, metrics: UnitMetrics): number {
    if (metrics.textLength < 24 || metrics.textLength > 320) return 0;
    const nearPrimaryTitle = hasNearbyPrimaryTitle(element) || hasPreviousPrimaryTitleSibling(element);
    if (!metrics.hasReadableSentence && !nearPrimaryTitle) return 0;

    const hint = getStructuralHint(element);
    let score = 0;

    if (SUBTITLE_PATTERN.test(hint)) score += 4;
    if (isInReadableContainer(element)) score += 1.5;
    if (hasNearbyPrimaryTitle(element)) score += 2;
    if (hasPreviousPrimaryTitleSibling(element)) score += 3;
    if (metrics.linkDensity <= 0.25) score += 1;

    score -= getUiPenalty(element, metrics);
    score -= NOISE_PATTERN.test(hint) ? 4 : 0;

    return score;
}

function scoreContentCard(element: Element, metrics: UnitMetrics): number {
    const tag = element.tagName.toLowerCase();
    if (['body', 'main', 'article', 'a', 'p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'figcaption'].includes(tag)) return 0;
    if (element.getAttribute('role') === 'list') return 0;
    if (metrics.textLength < 40 || metrics.textLength > 1200) return 0;
    if (metrics.buttonCount > 1) return 0;

    const hint = getStructuralHint(element);
    const hasHeadingChild = element.querySelector('h2, h3, h4, [role="heading"], strong, b') !== null;
    const hasReadableChild = Array.from(element.children)
        .some(child => getNormalizedText(child).length >= 24 && /[.!?。！？]/.test(getNormalizedText(child)));

    let score = 0;
    if (CARD_PATTERN.test(hint)) score += 2.5;
    if (INTRO_CARD_PATTERN.test(hint)) score += 3;
    if (hasHeadingChild) score += 2;
    if (hasReadableChild || metrics.hasReadableSentence) score += 2;
    if (metrics.childTextBlockCount >= 2) score += 1.5;
    if (isInReadableContainer(element)) score += 1;
    if (isEarlyInContainer(element) && metrics.textLength >= 80 && metrics.linkDensity <= 0.35) score += 1;
    if (metrics.linkDensity <= 0.35) score += 1;
    if (element.hasAttribute('aria-expanded')) score += 1;

    score -= getUiPenalty(element, metrics);
    score -= NOISE_PATTERN.test(hint) ? 4 : 0;
    score -= metrics.linkDensity > 0.55 ? 3 : 0;

    return score;
}

function scoreForumTopic(element: Element, metrics: UnitMetrics): number {
    const tag = element.tagName.toLowerCase();
    if (!['a', 'h2', 'h3', 'span', 'div'].includes(tag)) return 0;
    if (!looksLikeTitleText(metrics.text)) return 0;

    const hint = getStructuralHint(element);
    const row = element.closest('li, tr, article, [role="row"], .topic-list-item, .topic-row, .discussion, .thread, .post');
    const rowHint = row ? getStructuralHint(row) : '';
    const rowText = row ? getNormalizedText(row) : '';
    const hasForumStats = Boolean(row?.querySelector('.replies, .views, .activity, .posts, .posters, [class*="reply"], [class*="view"], [class*="activity"]'));

    let score = 0;
    if (FORUM_TOPIC_PATTERN.test(`${hint} ${rowHint}`)) score += 3;
    if (row && /(replies|views|activity|comments|last post|latest|\d+\s*(replies|views|comments)|\d+[hmwd]\b)/i.test(rowText)) score += 2;
    if (hasForumStats) score += 2;
    if (tag === 'a' && element.getAttribute('href')) score += 1.5;
    if (metrics.linkDensity <= 1) score += 1;
    if (row && row.querySelector('.topic-excerpt, .excerpt, [class*="excerpt"]')) score += 1;

    score -= isMetadataElement(element, metrics) ? 5 : 0;
    score -= getUiPenalty(element, metrics);

    return score;
}

function scoreForumExcerpt(element: Element, metrics: UnitMetrics): number {
    if (metrics.textLength < 35 || metrics.textLength > 420) return 0;
    if (!metrics.hasReadableSentence) return 0;

    const hint = getStructuralHint(element);
    let score = 0;

    if (/\b(excerpt|summary|preview)\b/i.test(hint)) score += 4;
    if (element.closest('.topic-list-item, .topic-row, .discussion, .thread, li, article')) score += 1.5;
    if (metrics.linkDensity <= 0.25) score += 1;

    score -= getUiPenalty(element, metrics);
    score -= NOISE_PATTERN.test(hint) ? 3 : 0;

    return score;
}

function isStructuralUi(element: Element, metrics: UnitMetrics, allowedPageTranslateRoot?: Element): boolean {
    const tag = element.tagName.toLowerCase();
    if (['nav', 'footer', 'form', 'dialog'].includes(tag)) return true;
    if (tag === 'aside' && !isInReadableContainer(element)) return true;

    const role = element.getAttribute('role')?.toLowerCase();
    if (role && ['navigation', 'menu', 'menubar', 'toolbar', 'tablist', 'tab', 'dialog'].includes(role)) return true;
    if (role === 'button' && !isRichReadingControl(element, metrics)) return true;

    if (element.closest('nav, footer, form, dialog, [role="navigation"], [role="menu"], [role="toolbar"], [role="tablist"]')) return true;
    if (element.closest(withPageTranslateOverride('[hidden], [aria-hidden="true"], .notranslate, [translate="no"]', element, allowedPageTranslateRoot))) return true;
    if (isCodeEditorToolbar(element)) return true;

    return false;
}

function isCodeEditorToolbar(element: Element): boolean {
    const header = element.closest('header');
    if (!header || header.querySelector('h1, h2, h3, h4, h5, h6')) return false;
    if (getNormalizedText(header).length > 180 || header.querySelectorAll('button').length < 2) return false;
    const editor = header.parentElement;
    if (!editor || editor.matches('article, main, body')) return false;
    // A short title beside editor actions is UI; nearby article headings are not.
    return Array.from(editor.children).some(child => child !== header
        && child.querySelector('textarea') && child.querySelector('pre'));
}

function isMetadataElement(element: Element, metrics: UnitMetrics): boolean {
    const hint = getStructuralHint(element);
    const text = metrics.text;

    if (META_PATTERN.test(hint) && metrics.textLength <= 180) return true;
    if (STAT_TEXT_PATTERN.test(text)) return true;
    if (FILE_META_TEXT_PATTERN.test(text) && metrics.textLength <= 140) return true;
    if (/^\d+(\.\d+)?[kKmM]?$/.test(text)) return true;
    if (/^\d+\s*(repl(?:y|ies)|views?|comments?|likes?|votes?)$/i.test(text)) return true;
    if (/^no\s+(repl(?:y|ies)|views?|comments?|likes?|votes?)$/i.test(text)
        && element.matches('a, h2, [role="heading"][aria-level="2"]')) return true;
    if (/^\d+[smhdw]\s*(ago)?$/i.test(text)) return true;
    if (isArticleMetadataField(element)) return true;

    return false;
}

function isArticleMetadataField(element: Element): boolean {
    const article = element.closest('article, [role="article"]');
    if (!article) return false;
    for (let field: Element | null = element, depth = 0; field && field !== article && depth < 3; field = field.parentElement, depth++) {
        const children = Array.from(field.children);
        if (children.length < 2 || children.length > 4) continue;
        const label = children.find(child => child.matches('h3, h4, dt, label'));
        if (!label) continue;
        const labelText = getNormalizedText(label);
        if (!/^(?:last updated(?: on)?|# of hits|hit count|page views)\s*:?$/i.test(labelText)) continue;
        if (getNormalizedText(field).length > 180) continue;
        const value = children.find(child => child !== label && child.matches('p, time, dd, span'));
        if (/^last updated(?: on)?\s*:?$/i.test(labelText) && value) {
            const date = value.getAttribute('datetime') || getNormalizedText(value);
            if (/^(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}|\d{4}[-/]\d{1,2}[-/]\d{1,2})$/i.test(date)) return true;
        }
        if (/^(?:# of hits|hit count|page views)\s*:?$/i.test(labelText)) {
            if (value && /^\d[\d,.]*$/.test(getNormalizedText(value))) return true;
            if (Array.from(field.querySelectorAll('button[aria-label]')).some(button => /\b(hit counter|people have visited|page views)\b/i.test(button.getAttribute('aria-label') ?? ''))) return true;
        }
    }
    return false;
}

function isNoiseElement(element: Element, metrics: UnitMetrics): boolean {
    const hint = getStructuralHint(element);
    if (!NOISE_PATTERN.test(hint)) return false;
    if (isCompactNoiseActionCluster(element, metrics)) return true;
    if (isReadableProseUnit(element, metrics)) return false;

    if (metrics.proseEvidence.strength === 'weak' && metrics.proseEvidence.interactiveDensity < MAX_INTERACTIVE_DENSITY) return false;
    if (metrics.textLength > 600 && metrics.hasReadableSentence && metrics.proseEvidence.interactiveDensity < 0.25) return false;
    return true;
}

function isCompactNoiseActionCluster(element: Element, metrics: UnitMetrics): boolean {
    const hasNoiseAction = NOISE_PATTERN.test(metrics.interactiveSignalText)
        || /\b(sign up|subscribe|join|share|follow)\b/i.test(metrics.interactiveSignalText);
    if (!hasNoiseAction) return false;
    if (metrics.buttonCount === 0) return false;
    if (metrics.textLength > 180) return false;
    if (!element.querySelector('h1, h2, h3, [role="heading"]')) return false;

    const hasLongParagraph = Array.from(element.querySelectorAll('p, blockquote, figcaption, div'))
        .some(child => getNormalizedText(child).length >= 80);
    return !hasLongParagraph;
}

function isReadableProseUnit(element: Element, metrics: UnitMetrics): boolean {
    if (metrics.proseEvidence.strength !== 'strong') return false;
    if (element.closest('nav, footer, form, dialog, [role="navigation"], [role="menu"], [role="toolbar"], [role="tablist"]')) return false;
    return true;
}

function getUiPenalty(element: Element, metrics: UnitMetrics): number {
    const hint = getStructuralHint(element);
    let penalty = 0;

    if (UI_PATTERN.test(hint) && !isRichReadingControl(element, metrics)) penalty += 3;
    if (element.closest('button, nav, [role="navigation"]')) penalty += 4;
    if (element.closest('[role="button"]') && !isRichReadingControl(element, metrics)) penalty += 4;
    if (metrics.buttonCount > 0 && metrics.textLength < 160) penalty += 2;
    if (metrics.linkCount >= 3 && metrics.textLength < 220) penalty += 2;

    return penalty;
}

function isRichReadingControl(element: Element, metrics: UnitMetrics): boolean {
    if (element.getAttribute('role')?.toLowerCase() !== 'button') return false;
    if (element.tagName.toLowerCase() === 'button') return false;
    if (element.closest('nav, footer, form, dialog, [role="navigation"], [role="menu"], [role="menubar"], [role="toolbar"], [role="tablist"]')) return false;
    if (metrics.textLength < 80 || metrics.textLength > 1200) return false;
    if (metrics.linkDensity > 0.35 || metrics.buttonCount > 0) return false;
    if (metrics.childTextBlockCount < 2 || !metrics.hasReadableSentence) return false;

    const hint = getStructuralHint(element);
    if (!CARD_PATTERN.test(hint)) return false;

    return Array.from(element.children)
        .some(child => getNormalizedText(child).length >= 40 && /[.!?。！？]/.test(getNormalizedText(child)));
}

function isInReadableContainer(element: Element): boolean {
    return Boolean(element.closest('article, main, [role="main"], [role="article"], .markdown-body, .prose, .content, .article, .post, .story, .docs, .document'));
}

function hasNearbyReadableText(element: Element): boolean {
    const parent = element.parentElement;
    if (!parent) return false;
    const nearbyElements = [
        ...Array.from(parent.querySelectorAll('p, blockquote, li, figcaption, [class*="subtitle"], [class*="dek"], [class*="lead"], [class*="summary"], [class*="description"]')),
        ...Array.from(parent.children)
    ];

    return nearbyElements
        .filter(node => node !== element)
        .some(node => getNormalizedText(node).length >= 60);
}

function hasNearbyPrimaryTitle(element: Element): boolean {
    const parent = element.parentElement;
    if (!parent) return false;
    const previousSiblings = getPreviousElementSiblings(element, 3);
    if (previousSiblings.some(sibling => matchesPrimaryTitle(sibling))) return true;
    return parent.querySelector('h1, h2, [role="heading"][aria-level="1"], [role="heading"][aria-level="2"]') !== null;
}

function hasPreviousPrimaryTitleSibling(element: Element): boolean {
    return getPreviousElementSiblings(element, 2).some(sibling => matchesPrimaryTitle(sibling));
}

function matchesPrimaryTitle(element: Element): boolean {
    const tag = element.tagName.toLowerCase();
    if (tag === 'h1' || tag === 'h2') return true;
    if (element.getAttribute('role') === 'heading') {
        const level = Number(element.getAttribute('aria-level') ?? '0');
        return level === 1 || level === 2;
    }
    return false;
}

function getPreviousElementSiblings(element: Element, limit: number): Element[] {
    const siblings: Element[] = [];
    let current = element.previousElementSibling;

    while (current && siblings.length < limit) {
        siblings.push(current);
        current = current.previousElementSibling;
    }

    return siblings;
}

function isEarlyInContainer(element: Element): boolean {
    const parent = element.parentElement;
    if (!parent) return false;
    const siblings = Array.from(parent.children);
    const index = siblings.indexOf(element);
    return index >= 0 && index <= Math.max(2, Math.floor(siblings.length * 0.2));
}

function looksLikeTitleText(text: string): boolean {
    if (text.length < 8 || text.length > 240) return false;
    if (STAT_TEXT_PATTERN.test(text)) return false;
    if (/^[\d\s.,:%+-]+$/.test(text)) return false;
    return /[A-Za-z]/.test(text);
}

function getUnitMetrics(element: Element): UnitMetrics {
    const text = getNormalizedText(element);
    const proseEvidence = getProseEvidence(element);
    const links = Array.from(element.querySelectorAll('a'));
    const buttons = Array.from(element.querySelectorAll('button, [role="button"], input[type="button"], input[type="submit"]'));
    const linkTextLength = links.reduce((sum, link) => sum + getNormalizedText(link).length, 0);
    const interactiveSignalText = [...links, ...buttons]
        .map(item => getNormalizedText(item))
        .join(' ');
    const childTextBlockCount = Array.from(element.children)
        .filter(child => getNormalizedText(child).length >= 8)
        .length;

    return {
        text,
        textLength: text.length,
        linkDensity: text.length > 0 ? linkTextLength / text.length : 0,
        linkCount: links.length,
        buttonCount: buttons.length,
        interactiveSignalText,
        childTextBlockCount,
        hasReadableSentence: proseEvidence.hasSentence || proseEvidence.hasEnoughWords,
        proseEvidence
    };
}

function getNormalizedText(element: Element): string {
    return element.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function allow(kind: ContentUnitKind, confidence: number, reason: string): ContentUnitDecision {
    return { action: 'allow', kind, confidence, reasons: [reason] };
}

function skip(kind: ContentUnitKind, confidence: number, reason: string): ContentUnitDecision {
    return { action: 'skip', kind, confidence, reasons: [reason] };
}

function neutral(reason: string): ContentUnitDecision {
    return { action: 'neutral', confidence: 0, reasons: [reason] };
}
