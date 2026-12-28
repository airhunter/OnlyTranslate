import { config } from '@/entrypoints/utils/config'
import { t } from '@/entrypoints/utils/i18n/page'
import { formatTranslationFailure } from '@/entrypoints/utils/translationFailure'

export const RATE_LIMIT_NOTICE_ID = 'only-translate-rate-limit-notice'
export const SUBTITLE_RATE_LIMIT_NOTICE_ID = 'only-translate-subtitle-rate-limit-notice'

type NoticeScope = 'page' | 'subtitle'

const NOTICE_STYLE = `
  .notice { position: fixed; z-index: 2147483647; top: 16px; left: 50%; display: flex; box-sizing: border-box; width: max-content; max-width: min(720px, calc(100vw - 32px)); flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 10px 10px 16px; border: 1px solid #ecd2a4; border-radius: 10px; background: #fffaf0; color: #8a5a10; font: 13px/1.5 system-ui, sans-serif; box-shadow: 0 10px 28px rgb(31 38 50 / 16%); transform: translateX(-50%); }
  .message { flex: 1 1 260px; }
  button { flex: none; padding: 4px 10px; border: 1px solid currentcolor; border-radius: 7px; background: transparent; color: inherit; font: inherit; font-size: 12px; cursor: pointer; }
  button:hover { background: rgb(164 106 18 / 10%); }
  .close { padding: 2px 7px; border-color: transparent; font-size: 17px; line-height: 1.2; }
  .notice.subtitle { top: 72px; }
  @media (prefers-color-scheme: dark) { .notice { border-color: #6b5226; background: #2c2619; color: #f0cd8c; } }
`

function openSettings(): void {
  const extensionGlobals = globalThis as typeof globalThis & {
    browser?: { runtime?: { sendMessage?: (message: unknown) => Promise<unknown> } }
    chrome?: { runtime?: { sendMessage?: (message: unknown) => Promise<unknown> } }
  }
  void (extensionGlobals.browser ?? extensionGlobals.chrome)?.runtime
    ?.sendMessage?.({ type: 'openOptionsPage' })?.catch(() => undefined)
}

/** 全屏时只有全屏元素内的内容可见。 */
function mountNotice(host: HTMLElement): void {
  const fullscreen = document.fullscreenElement
  const parent = fullscreen && !(fullscreen instanceof HTMLVideoElement) ? fullscreen : document.documentElement
  if (host.parentElement !== parent) parent.append(host)
}

function noticeId(scope: NoticeScope): string {
  return scope === 'subtitle' ? SUBTITLE_RATE_LIMIT_NOTICE_ID : RATE_LIMIT_NOTICE_ID
}

export function hideRateLimitNotice(scope: NoticeScope = 'page'): void {
  document.getElementById(noticeId(scope))?.remove()
}

/** 整页或字幕翻译因限流停下时，统一提示一次，不在每个段落上分别报错。 */
export function showRateLimitNotice(
  options: { retryAfterSeconds?: number, scope?: NoticeScope },
  onContinue: () => void,
): void {
  const { retryAfterSeconds, scope = 'page' } = options
  hideRateLimitNotice(scope)
  const host = document.createElement('div')
  host.id = noticeId(scope)
  host.className = 'notranslate'
  host.setAttribute('translate', 'no')
  // 用 Shadow DOM 隔开网页样式。
  const root = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = NOTICE_STYLE

  const notice = document.createElement('div')
  notice.className = `notice ${scope}`
  notice.setAttribute('role', 'alert')
  const message = document.createElement('span')
  message.className = 'message'
  message.textContent = formatTranslationFailure('rateLimit', config, t, {
    retryAfterSeconds,
    paused: scope === 'subtitle' ? 'subtitle' : true,
  })

  const createButton = (className: string, label: string, onClick: () => void) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = className
    button.textContent = label
    button.addEventListener('click', onClick)
    return button
  }
  const close = createButton('close', '×', () => hideRateLimitNotice(scope))
  close.setAttribute('aria-label', t('translationFailure.dismiss'))
  notice.append(
    message,
    createButton('continue', t('translationFailure.continue'), onContinue),
    createButton('settings', t('translationFailure.switchService'), openSettings),
    close,
  )
  root.append(style, notice)
  // 全屏时提示位于播放器内，点击不能触发播放或暂停。
  for (const type of ['click', 'dblclick', 'mousedown', 'pointerdown']) {
    host.addEventListener(type, event => event.stopPropagation())
  }
  mountNotice(host)
  document.addEventListener('fullscreenchange', function handleFullscreenChange() {
    if (host.isConnected) mountNotice(host)
    else document.removeEventListener('fullscreenchange', handleFullscreenChange)
  })
}
