import type {
    TranslationTargetContext,
    TranslationTargetOverride,
    TranslationTargetSkip
} from '@/entrypoints/main/translationTarget/types';

export type SiteProfileMode = 'smart' | 'full';

export interface SiteProfileContext {
    mode: SiteProfileMode;
    scope?: string;
    // The user pointed at this node (hover, shortcut or click) instead of translating the page.
    manual?: boolean;
}

export type SiteProfileResult = Element | { skip: true } | false | undefined;

export type SiteProfileSelect = (node: Element, context: SiteProfileContext) => SiteProfileResult;
export type SiteProfileReplace = (node: Element, translatedHTML: string) => void;
export type SiteProfileSupplemental = (root: ParentNode, context: SiteProfileContext) => Element[];
export type SiteProfileAfterBilingualAppend = (
    node: HTMLElement,
    translationNode: HTMLElement,
    appendTarget: HTMLElement,
    insertionNode: HTMLElement
) => void;
export type SiteProfileTargetAllow = (node: Element, context: TranslationTargetContext) => TranslationTargetOverride | false | undefined;
export type SiteProfileTargetSkip = (node: Element, context: TranslationTargetContext) => TranslationTargetSkip | false | undefined;
export type SiteProfileAppendTarget = (node: HTMLElement, context: TranslationTargetContext) => HTMLElement | false | undefined;
export type SiteProfileExpandTarget = (node: Element, context: TranslationTargetContext) => Element[] | false | undefined;
export type SiteProfileFastPathTargetCollector = (root: ParentNode, context: SiteProfileContext) => Element[] | false | undefined;
export type SiteProfileShouldKeepNestedTarget = (parent: Element, child: Element, context: TranslationTargetContext) => boolean;
export type SiteProfileTextExclude = (node: Element) => boolean;
export type InlineLinkPolicy = 'preserve' | 'translate';

export interface SiteProfile {
    id: string;
    domains: string[];
    targetStrategy?: 'profile-first';
    rootsSelector?: string;
    targetSelector?: string;
    ignoreSelector?: string;
    keepSelector?: string;
    select?: SiteProfileSelect;
    replace?: SiteProfileReplace;
    supplemental?: SiteProfileSupplemental;
    preserveSupplementalTargets?: boolean;
    afterBilingualAppend?: SiteProfileAfterBilingualAppend;
    allowTarget?: SiteProfileTargetAllow;
    allowOversizedMarkup?: (node: Element) => boolean;
    skipTarget?: SiteProfileTargetSkip;
    appendTarget?: SiteProfileAppendTarget;
    expandTarget?: SiteProfileExpandTarget;
    // Complete smart-mode target set. When it has enough readable text, the generic DOM scan is skipped.
    collectFastPathTargets?: SiteProfileFastPathTargetCollector;
    shouldKeepNestedTarget?: SiteProfileShouldKeepNestedTarget;
    // An exact ARIA-hidden parent for a verified target. Style mutation checks
    // may also ask about its parent or descendants. CSS/hidden still apply.
    ariaHiddenAncestor?: (node: Element) => Element | null;
    smartMutationAttributes?: readonly string[];
    // Exclude duplicated or derived descendants from a parent target's bilingual source text.
    excludeFromText?: SiteProfileTextExclude;
    preserveBilingualParagraphs?: (node: Element) => boolean;
    // Opt-in policy for links inside recognized smart-mode reading targets only.
    inlineLink?: (node: Element) => InlineLinkPolicy | false;
}

export interface SelectCompatFn {
    [domain: string]: SiteProfileSelect;
}

export interface KeepSelectorCompatFn {
    [domain: string]: string;
}

export interface ReplaceCompatFn {
    [domain: string]: SiteProfileReplace;
}

export interface SupplementalCompatFn {
    [domain: string]: SiteProfileSupplemental;
}

export interface AfterBilingualAppendCompatFn {
    [domain: string]: SiteProfileAfterBilingualAppend;
}

export interface ExpandTargetCompatFn {
    [domain: string]: SiteProfileExpandTarget;
}

export interface ShouldKeepNestedTargetCompatFn {
    [domain: string]: SiteProfileShouldKeepNestedTarget;
}

export interface TextExcludeCompatFn {
    [domain: string]: SiteProfileTextExclude;
}
