import { setTranslationStyle } from '@/entrypoints/main/translationLayout';
import type { SiteProfile } from './types';

// 文章头部的标题、系列和日期各自绝对定位并固定在容器底部（bottom: 96/64/4px）。
// 插入译文后元素向上增高，会叠到上方元素上；改为在头部底部按正常文档流排列。
const POST_HEADER_SELECTOR = 'main div[class^="Post_post_header__"]';
const POST_HEADER_TEXT_SELECTOR = ':scope > h1, :scope > h5, :scope > div[class^="Post_post_date__"]';

export const chrisLoyProfile: SiteProfile = {
    id: 'chris-loy-blog',
    domains: ['chrisloy.dev'],
    afterBilingualAppend: (node) => {
        const header = node.closest<HTMLElement>(POST_HEADER_SELECTOR);
        if (!header) return;

        setTranslationStyle(node, header, 'display', 'flex');
        setTranslationStyle(node, header, 'flex-direction', 'column');
        setTranslationStyle(node, header, 'justify-content', 'flex-end');
        for (const item of Array.from(header.querySelectorAll<HTMLElement>(POST_HEADER_TEXT_SELECTOR))) {
            setTranslationStyle(node, item, 'position', 'relative');
            setTranslationStyle(node, item, 'top', 'auto');
            setTranslationStyle(node, item, 'bottom', 'auto');
        }
    }
};
