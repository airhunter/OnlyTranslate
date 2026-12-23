import { afterEach, describe, expect, it, vi } from 'vitest'
import { isSameHotkey, matchesHotkey, parseHotkey, resolveHotkey } from '@/entrypoints/utils/hotkey'
import { getVideoSubtitleHotkeyLabel, setupVideoSubtitleHotkey } from '@/entrypoints/video/hotkey'

const altV = { key: 'v', code: 'KeyV', altKey: true }
let dispose: (() => void) | undefined

function setup(overrides = {}, toggled = true, isTrustedEvent = () => true) {
  const config = { enableVideoSubtitle: true, videoSubtitleHotkey: 'Alt+V', customVideoSubtitleHotkey: '', ...overrides }
  const toggle = vi.fn(() => toggled)
  dispose = setupVideoSubtitleHotkey({ config, toggle, isTrustedEvent })
  return { config, toggle }
}

function press(init: KeyboardEventInit, target: EventTarget = document.body) {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init })
  target.dispatchEvent(event)
  return event
}

describe('video subtitle hotkey', () => {
  afterEach(() => {
    dispose?.()
    dispose = undefined
    document.body.innerHTML = ''
  })

  it('toggles once per press and still lets other shortcut listeners see the key', () => {
    const { toggle } = setup()
    const other = vi.fn()
    window.addEventListener('keydown', other)
    expect(press(altV).defaultPrevented).toBe(true)
    press({ ...altV, repeat: true })
    window.removeEventListener('keydown', other)
    expect(toggle).toHaveBeenCalledOnce()
    expect(other).toHaveBeenCalledTimes(2)
  })

  it('matches the physical key when macOS Option produces a symbol', () => {
    const { toggle } = setup()
    press({ key: '√', code: 'KeyV', altKey: true })
    expect(toggle).toHaveBeenCalledOnce()
  })

  it('requires an exact modifier match and a trusted event', () => {
    const { toggle } = setup()
    press({ key: 'v', code: 'KeyV' })
    press({ ...altV, ctrlKey: true })
    expect(toggle).not.toHaveBeenCalled()
    dispose?.()
    const untrusted = setup({}, true, () => false)
    press(altV)
    expect(untrusted.toggle).not.toHaveBeenCalled()
  })

  it('ignores text fields, including those in shadow roots, but not sliders', () => {
    const { toggle } = setup()
    document.body.innerHTML = '<input id="text"><textarea></textarea><input id="seek" type="range"><div id="host"></div>'
    const root = document.querySelector('#host')!.attachShadow({ mode: 'open' })
    root.innerHTML = '<input>'
    press(altV, document.querySelector('#text')!)
    press(altV, document.querySelector('textarea')!)
    press(altV, root.querySelector('input')!)
    expect(toggle).not.toHaveBeenCalled()
    press(altV, document.querySelector('#seek')!)
    expect(toggle).toHaveBeenCalledOnce()
  })

  it('leaves the key alone when there is no video to toggle', () => {
    setup({}, false)
    expect(press(altV).defaultPrevented).toBe(false)
  })

  it('follows live settings', () => {
    const { config, toggle } = setup()
    config.videoSubtitleHotkey = 'none'
    press(altV)
    config.videoSubtitleHotkey = 'Alt+V'
    config.enableVideoSubtitle = false
    press(altV)
    expect(toggle).not.toHaveBeenCalled()
    Object.assign(config, { enableVideoSubtitle: true, videoSubtitleHotkey: 'custom', customVideoSubtitleHotkey: 'ctrl+shift+1' })
    press({ key: '!', code: 'Digit1', ctrlKey: true, shiftKey: true })
    expect(toggle).toHaveBeenCalledOnce()
  })

  it('labels, resolves and compares shortcuts', () => {
    expect(getVideoSubtitleHotkeyLabel({ videoSubtitleHotkey: 'none' })).toBe('')
    expect(getVideoSubtitleHotkeyLabel({ videoSubtitleHotkey: 'F8' })).toBe('F8')
    expect(resolveHotkey('custom', 'alt+x')).toBe('alt+x')
    expect(resolveHotkey('custom', 'none')).toBe('')
    expect(isSameHotkey('Ctrl+Shift+T', 'shift+ctrl+t')).toBe(true)
    expect(isSameHotkey('Alt+V', 'Alt+T')).toBe(false)
    expect(isSameHotkey('', '')).toBe(false)
  })

  it('does not confuse special keys whose codes overlap', () => {
    const backspace = new KeyboardEvent('keydown', { key: 'Backspace', code: 'Backspace', altKey: true })
    const pageUp = new KeyboardEvent('keydown', { key: 'PageUp', code: 'PageUp', altKey: true })
    expect(matchesHotkey(backspace, parseHotkey('alt+space'))).toBe(false)
    expect(matchesHotkey(pageUp, parseHotkey('alt+arrowup'))).toBe(false)
  })
})
