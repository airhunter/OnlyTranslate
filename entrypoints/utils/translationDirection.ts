import { config } from "@/entrypoints/utils/config";
import { detectlang } from "@/entrypoints/utils/common";

export interface TranslationDirection {
  sourceLang: string;
  targetLang: string;
  shouldTranslate: boolean;
}

function isChineseLanguage(lang: string): boolean {
  return /^zh(-|$)/i.test(lang);
}

// 简繁互译关闭时，简体和繁体中文视为同一种语言。
export function isSameTranslationLanguage(sourceLang: string, targetLang: string): boolean {
  if (sourceLang === targetLang) return true;
  return !config.translateChineseVariants && isChineseLanguage(sourceLang) && isChineseLanguage(targetLang);
}

function cleanForDetection(origin: string): string {
  return origin.replace(/[\s\u3000]+/g, ' ').trim();
}

export function resolveTranslationDirection(origin: string): TranslationDirection {
  const sourceLang = detectlang(cleanForDetection(origin));
  let targetLang = config.to;

  if (
    config.bidirectionalTranslation &&
    config.bidirectionalTarget &&
    config.bidirectionalTarget !== config.to
  ) {
    targetLang = isSameTranslationLanguage(sourceLang, config.to) ? config.bidirectionalTarget : config.to;
  }

  return {
    sourceLang,
    targetLang,
    shouldTranslate: !isSameTranslationLanguage(sourceLang, targetLang),
  };
}

export function shouldTranslateText(origin: string): boolean {
  return resolveTranslationDirection(origin).shouldTranslate;
}
