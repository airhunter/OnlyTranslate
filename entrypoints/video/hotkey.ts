import { matchesHotkey, parseHotkey, resolveHotkey } from '@/entrypoints/utils/hotkey'

export interface VideoSubtitleHotkeyConfig {
    enableVideoSubtitle?: boolean
    videoSubtitleHotkey?: string
    customVideoSubtitleHotkey?: string
}

const NON_TEXT_INPUT_TYPES = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit'])

function isTypingTarget(event: KeyboardEvent): boolean {
    // composedPath 能取到 Shadow DOM 内真正获得焦点的元素。
    const target = event.composedPath()[0]
    if (target instanceof HTMLInputElement) return !NON_TEXT_INPUT_TYPES.has(target.type)
    return target instanceof HTMLTextAreaElement
        || target instanceof HTMLSelectElement
        || (target instanceof HTMLElement && target.isContentEditable)
}

export function getVideoSubtitleHotkeyLabel(config: VideoSubtitleHotkeyConfig): string {
    const parsed = parseHotkey(resolveHotkey(config.videoSubtitleHotkey, config.customVideoSubtitleHotkey))
    return parsed.isValid ? parsed.displayName : ''
}

/** toggle 返回 false 表示当前页面没有可切换的视频，此时不拦截按键。 */
export function setupVideoSubtitleHotkey(options: {
    config: VideoSubtitleHotkeyConfig
    toggle: () => boolean
    isTrustedEvent?: (event: KeyboardEvent) => boolean
}): () => void {
    const { config, toggle, isTrustedEvent = event => event.isTrusted } = options
    const onKeydown = (event: KeyboardEvent) => {
        if (!isTrustedEvent(event) || event.repeat || event.isComposing || !config.enableVideoSubtitle) return
        const parsed = parseHotkey(resolveHotkey(config.videoSubtitleHotkey, config.customVideoSubtitleHotkey))
        if (!matchesHotkey(event, parsed) || isTypingTarget(event)) return
        // 不阻止冒泡：悬停翻译需要看到完整按键，才能区分单按 Alt 和组合键。
        if (toggle()) event.preventDefault()
    }
    window.addEventListener('keydown', onKeydown, true)
    return () => window.removeEventListener('keydown', onKeydown, true)
}
