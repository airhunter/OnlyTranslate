import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import FloatingBall from '@/components/FloatingBall.vue'
import type { PageTranslationStatus } from '@/entrypoints/utils/pageTranslationStatus'
import { setLocale } from '@/entrypoints/utils/i18n'

const floatingBallSource = readFileSync(resolve(process.cwd(), 'components/FloatingBall.vue'), 'utf8')

async function trustedClick(target: Element) {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'isTrusted', { value: true })
  target.dispatchEvent(event)
  await nextTick()
}

const mockConfig = vi.hoisted(() => ({
  animations: false,
  display: 1,
  service: 'deepseek',
  translationScope: 'smart' as 'smart' | 'full',
  token: {
    deepseek: 'deepseek-token',
    openai: 'openai-token'
  } as Record<string, string>,
  customProviders: [] as Array<{ id: string; name?: string; url?: string }>
}))

vi.mock('@/entrypoints/utils/config', () => ({
  config: mockConfig
}))

describe('FloatingBall', () => {
  beforeEach(() => {
    mockConfig.animations = false
    mockConfig.display = 1
    mockConfig.service = 'deepseek'
    mockConfig.translationScope = 'smart'
    mockConfig.token = {
      deepseek: 'deepseek-token',
      openai: 'openai-token'
    }
    mockConfig.customProviders = []
    setLocale('zh-CN')
  })

  it('keeps primary translation separate from toolbar expansion controls', async () => {
    const onTranslationToggle = vi.fn()
    const onScopeChanged = vi.fn()
    const onSettingsClick = vi.fn()
    const onPositionChanged = vi.fn()
    const onServiceChanged = vi.fn()
    const onOpenReading = vi.fn()

    const wrapper = mount(FloatingBall, {
      props: {
        onTranslationToggle,
        onScopeChanged,
        onSettingsClick,
        onPositionChanged,
        onServiceChanged,
        onOpenReading
      },
      attachTo: document.body
    })

    expect(wrapper.get('.fr-floating-ball [data-testid="floating-toolbar"]').classes()).not.toContain('floating-toolbar--open')

    const trigger = wrapper.get('[data-testid="floating-ball-trigger"]')
    await trigger.trigger('mousedown', { button: 0, clientX: 100, clientY: 100 })
    document.dispatchEvent(new MouseEvent('mouseup', { clientX: 100, clientY: 100, bubbles: true }))
    await nextTick()
    await trigger.trigger('click')
    expect(onTranslationToggle).not.toHaveBeenCalled()
    await trustedClick(trigger.element)

    expect(onTranslationToggle).toHaveBeenCalledWith(true)
    expect(onPositionChanged).not.toHaveBeenCalled()
    expect(wrapper.get('.fr-floating-ball [data-testid="floating-toolbar"]').classes()).not.toContain('floating-toolbar--open')

    await wrapper.get('[data-testid="floating-ball-more-trigger"]').trigger('click')

    expect(onTranslationToggle).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="floating-toolbar-translate"]').exists()).toBe(false)
    expect(wrapper.get('.fr-floating-ball [data-testid="floating-toolbar"]').classes()).toContain('floating-toolbar--open')
    expect(wrapper.text()).toContain('识文')
    expect(wrapper.text()).toContain('DeepSeek')
    expect(wrapper.text()).toContain('阅读')
    expect(wrapper.text()).toContain('更多')

    await wrapper.get('[data-testid="floating-toolbar-scope"]').trigger('mousedown', { button: 0, clientX: 120, clientY: 120 })
    await wrapper.get('[data-testid="floating-toolbar-scope"]').trigger('click')
    expect(onScopeChanged).toHaveBeenCalledWith('full')
    expect(wrapper.get('[data-testid="floating-toolbar-scope"]').attributes('data-scope')).toBe('full')
    expect(mockConfig.translationScope).toBe('smart')
    expect(onPositionChanged).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="floating-toolbar-scope"]').trigger('click')
    expect(onScopeChanged).toHaveBeenLastCalledWith('smart')
    expect(wrapper.get('[data-testid="floating-toolbar-scope"]').attributes('data-scope')).toBe('smart')
    expect(mockConfig.translationScope).toBe('smart')

    await wrapper.get('[data-testid="floating-toolbar-service"]').trigger('click')
    expect(wrapper.get('[data-testid="floating-toolbar-service-menu"]').classes()).toContain('service-menu--open')

    await wrapper.get('[data-testid="floating-toolbar-service-openai"]').trigger('click')
    expect(onServiceChanged).toHaveBeenCalledWith('openai')
    expect(wrapper.get('[data-testid="floating-toolbar-service"]').text()).toContain('OpenAI')
    expect(mockConfig.service).toBe('deepseek')

    await wrapper.get('[data-testid="floating-toolbar-more"]').trigger('click')
    expect(onSettingsClick).toHaveBeenCalledTimes(1)

    await wrapper.get('[data-testid="floating-ball-more-trigger"]').trigger('click')
    await wrapper.get('[data-testid="floating-toolbar-reading"]').trigger('click')
    expect(onOpenReading).toHaveBeenCalledTimes(1)

    wrapper.unmount()
  })

  it('turns the primary action into PDF reading on a PDF document', async () => {
    const onTranslationToggle = vi.fn()
    const onOpenPdf = vi.fn()
    const source = 'https://example.com/paper.pdf'
    const wrapper = mount(FloatingBall, {
      props: { pdfSource: source, onOpenPdf, onTranslationToggle },
      attachTo: document.body
    })

    const trigger = wrapper.get('[data-testid="floating-ball-trigger"]')
    expect(trigger.attributes('aria-label')).toBe('用只译阅读此 PDF')
    expect(wrapper.find('.floating-ball-pdf-mark').exists()).toBe(true)

    await wrapper.get('[data-testid="floating-ball-more-trigger"]').trigger('click')
    expect(wrapper.find('[data-testid="floating-toolbar-scope"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="floating-toolbar-open-pdf"]').text()).toBe('用只译阅读此 PDF')

    await trustedClick(trigger.element)
    expect(onOpenPdf).toHaveBeenCalledWith(source)
    expect(onTranslationToggle).not.toHaveBeenCalled()

    wrapper.unmount()
  })

  it('uses detached capsule styling and keeps settings secondary after primary translation', async () => {
    const wrapper = mount(FloatingBall, {
      attachTo: document.body
    })

    await wrapper.get('[data-testid="floating-ball-more-trigger"]').trigger('click')

    const trigger = wrapper.get('[data-testid="floating-ball-trigger"]')
    await trigger.trigger('mousedown', { button: 0, clientX: 100, clientY: 100 })
    document.dispatchEvent(new MouseEvent('mouseup', { clientX: 100, clientY: 100, bubbles: true }))
    await nextTick()
    await trustedClick(trigger.element)

    const toolbar = wrapper.get('[data-testid="floating-toolbar"]')
    expect(toolbar.classes()).toContain('floating-toolbar--detached')

    const moreButton = wrapper.get('[data-testid="floating-toolbar-more"]')

    expect(wrapper.find('[data-testid="floating-toolbar-translate"]').exists()).toBe(false)
    expect(wrapper.find('.check-mark').exists()).toBe(false)
    expect(moreButton.classes()).toContain('toolbar-button--secondary')
    expect(moreButton.classes()).not.toContain('toolbar-button--restore')

    wrapper.unmount()
  })

  it('syncs translation state from external page actions without toggling translation again', async ({ onTestFinished }) => {
    vi.useFakeTimers()
    onTestFinished(() => {
      vi.clearAllTimers()
      vi.useRealTimers()
    })
    const onTranslationToggle = vi.fn()
    const wrapper = mount(FloatingBall, {
      props: {
        onTranslationToggle
      },
      attachTo: document.body
    })

    await wrapper.get('[data-testid="floating-ball-more-trigger"]').trigger('click')

    const sync = (wrapper.vm as unknown as { syncTranslationState: (state: PageTranslationStatus) => void }).syncTranslationState
    sync({ phase: 'pending', source: 'manual' })
    await nextTick()
    expect(wrapper.find('.translation-progress').exists()).toBe(true)
    expect(wrapper.find('.check-mark').exists()).toBe(false)

    sync({ phase: 'empty', source: 'manual', reason: 'no-targets' })
    await nextTick()
    expect(wrapper.get('[role="status"]').text()).toContain('没有找到可翻译的内容')
    expect(wrapper.find('.check-mark').exists()).toBe(false)

    sync({ phase: 'translated' })
    await nextTick()

    expect(onTranslationToggle).not.toHaveBeenCalled()
    expect(wrapper.get('.fr-floating-ball').classes()).toContain('is-translating')
    expect(wrapper.find('.check-mark').exists()).toBe(true)

    sync({ phase: 'idle' })
    await nextTick()

    expect(onTranslationToggle).not.toHaveBeenCalled()
    expect(wrapper.get('.fr-floating-ball').classes()).not.toContain('is-translating')
    expect(wrapper.find('.check-mark').exists()).toBe(false)

    wrapper.unmount()
  })

  it('keeps automatic outcomes and previously recorded manual warnings quiet', async () => {
    const wrapper = mount(FloatingBall)
    try {
      const { syncTranslationState: sync } = wrapper.vm
      sync({ phase: 'empty', source: 'auto', reason: 'page-opt-out' })
      await nextTick()
      expect(wrapper.find('[role="status"]').exists()).toBe(false)

      sync({ phase: 'failed', source: 'auto' })
      await nextTick()
      expect(wrapper.find('[role="status"]').exists()).toBe(false)
      expect(wrapper.find('.check-mark').exists()).toBe(false)

      sync({ phase: 'failed', source: 'manual' }, false)
      await nextTick()
      expect(wrapper.find('[role="status"]').exists()).toBe(false)
    } finally {
      wrapper.unmount()
    }
  })

  it('dismisses manual warnings and gives each repeated failure a full timeout', async () => {
    vi.useFakeTimers()
    const onTranslationToggle = vi.fn()
    const wrapper = mount(FloatingBall, { props: { onTranslationToggle } })
    try {
      const { syncTranslationState: sync } = wrapper.vm
      const failure = { phase: 'failed', source: 'manual' } as const
      sync(failure)
      await nextTick()
      expect(wrapper.get('[role="status"]').text()).toContain('翻译失败')
      await wrapper.get('button[aria-label="关闭"]').trigger('click')
      expect(wrapper.find('[role="status"]').exists()).toBe(false)
      expect(onTranslationToggle).not.toHaveBeenCalled()
      expect(vi.getTimerCount()).toBe(0)

      sync({ ...failure })
      await vi.advanceTimersByTimeAsync(3000)
      sync({ ...failure })
      await vi.advanceTimersByTimeAsync(3000)
      expect(wrapper.get('[role="status"]').text()).toContain('翻译失败')
      await vi.advanceTimersByTimeAsync(2000)
      expect(wrapper.find('[role="status"]').exists()).toBe(false)

      sync({ ...failure })
      await nextTick()
      expect(wrapper.find('[role="status"]').exists()).toBe(true)
      sync({ phase: 'pending', source: 'manual' })
      await nextTick()
      expect(wrapper.find('[role="status"]').exists()).toBe(false)
      expect(vi.getTimerCount()).toBe(0)

      sync({ ...failure })
      expect(vi.getTimerCount()).toBe(1)
    } finally {
      wrapper.unmount()
      const remainingTimers = vi.getTimerCount()
      vi.useRealTimers()
      expect(remainingTimers).toBe(0)
    }
  })

  it('flips the warning using available viewport space on resize and after dragging', async () => {
    const height = vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(458)
    const wrapper = mount(FloatingBall, { attachTo: document.body })
    try {
      const ball = wrapper.get<HTMLElement>('.fr-floating-ball').element
      const rect = vi.spyOn(ball, 'getBoundingClientRect').mockReturnValue(new DOMRect(700, 406, 42, 42))
      wrapper.vm.syncTranslationState({ phase: 'failed', source: 'manual' })
      await nextTick()
      const hint = wrapper.get<HTMLElement>('.page-translation-message')
      Object.defineProperty(hint.element, 'scrollHeight', { value: 72 })

      window.dispatchEvent(new Event('resize'))
      await nextTick()
      await nextTick()
      expect(hint.classes()).toContain('page-translation-message--above')
      expect(hint.element.style.maxHeight).toBe('390px')

      height.mockReturnValue(700)
      window.dispatchEvent(new Event('resize'))
      await nextTick()
      await nextTick()
      expect(hint.classes()).not.toContain('page-translation-message--above')

      await wrapper.get('[data-testid="floating-ball-trigger"]').trigger('mousedown', {
        button: 0, clientX: 700, clientY: 406
      })
      rect.mockReturnValue(new DOMRect(700, 645, 42, 42))
      document.dispatchEvent(new MouseEvent('mouseup', { clientX: 700, clientY: 645, bubbles: true }))
      await nextTick()
      await nextTick()
      await nextTick()
      expect(hint.classes()).toContain('page-translation-message--above')
      expect(hint.element.style.maxHeight).toBe('629px')
    } finally {
      wrapper.unmount()
      height.mockRestore()
    }
  })

  it('closes the toolbar when the expansion entry is clicked again', async () => {
    const wrapper = mount(FloatingBall, {
      attachTo: document.body
    })

    const moreTrigger = wrapper.get('[data-testid="floating-ball-more-trigger"]')
    const toolbar = wrapper.get('[data-testid="floating-toolbar"]')

    await moreTrigger.trigger('click')
    expect(toolbar.classes()).toContain('floating-toolbar--open')

    await moreTrigger.trigger('click')
    expect(toolbar.classes()).not.toContain('floating-toolbar--open')

    wrapper.unmount()
  })

  it('renders the toolbar expansion entry as an icon-only button', () => {
    const wrapper = mount(FloatingBall, {
      attachTo: document.body
    })

    const moreTrigger = wrapper.get('[data-testid="floating-ball-more-trigger"]')

    expect(moreTrigger.text().trim()).toBe('')
    expect(moreTrigger.find('.floating-ball-more-icon').exists()).toBe(true)

    wrapper.unmount()
  })

  it('keeps both floating entries circular when the host page sets button size limits', () => {
    const fixedEntryStyles = ['floating-ball-more-trigger', 'floating-ball-trigger']
      .map(className => floatingBallSource.match(new RegExp(`\\.${className} \\{[^}]+\\}`, 's'))?.[0] ?? '')
      .join('\n')
    const widgetStyles = document.createElement('style')
    widgetStyles.textContent = fixedEntryStyles
    document.head.appendChild(widgetStyles)

    const hostStyles = document.createElement('style')
    hostStyles.textContent = 'button { min-width: 120px; min-height: 40px; max-height: 40px; }'
    document.head.appendChild(hostStyles)

    const wrapper = mount(FloatingBall, {
      attachTo: document.body
    })

    try {
      const moreTriggerStyle = getComputedStyle(wrapper.get('[data-testid="floating-ball-more-trigger"]').element)
      const primaryTriggerStyle = getComputedStyle(wrapper.get('[data-testid="floating-ball-trigger"]').element)

      expect(moreTriggerStyle.width).toBe('28px')
      expect(moreTriggerStyle.minWidth).toBe('28px')
      expect(moreTriggerStyle.maxWidth).toBe('28px')
      expect(moreTriggerStyle.height).toBe('28px')
      expect(moreTriggerStyle.minHeight).toBe('28px')
      expect(moreTriggerStyle.maxHeight).toBe('28px')
      expect(primaryTriggerStyle.width).toBe('42px')
      expect(primaryTriggerStyle.minWidth).toBe('42px')
      expect(primaryTriggerStyle.maxWidth).toBe('42px')
      expect(primaryTriggerStyle.height).toBe('42px')
      expect(primaryTriggerStyle.minHeight).toBe('42px')
      expect(primaryTriggerStyle.maxHeight).toBe('42px')
    } finally {
      wrapper.unmount()
      hostStyles.remove()
      widgetStyles.remove()
    }
  })

  it('persists side and vertical offset after dragging the recall entry', async () => {
    const onPositionChanged = vi.fn()
    const onTranslationToggle = vi.fn()

    const wrapper = mount(FloatingBall, {
      props: {
        onPositionChanged,
        onTranslationToggle
      },
      attachTo: document.body
    })

    const ball = wrapper.get('.fr-floating-ball').element as HTMLElement
    vi.spyOn(ball, 'getBoundingClientRect').mockReturnValue({
      x: 700,
      y: 220,
      left: 700,
      top: 220,
      right: 742,
      bottom: 262,
      width: 42,
      height: 42,
      toJSON: () => ({})
    } as DOMRect)

    await wrapper.get('[data-testid="floating-ball-trigger"]').trigger('mousedown', {
      button: 0,
      clientX: 700,
      clientY: 220
    })
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 760, clientY: 260, bubbles: true }))
    document.dispatchEvent(new MouseEvent('mouseup', { clientX: 760, clientY: 260, bubbles: true }))
    await wrapper.get('[data-testid="floating-ball-trigger"]').trigger('click')

    expect(onPositionChanged).toHaveBeenCalledWith('right', 220)
    expect(onTranslationToggle).not.toHaveBeenCalled()

    wrapper.unmount()
  })

  it('clamps the restored vertical offset when the viewport is resized smaller', async () => {
    const originalInnerHeight = window.innerHeight
    Object.defineProperty(window, 'innerHeight', {
      value: 800,
      configurable: true
    })

    const wrapper = mount(FloatingBall, {
      props: {
        offsetY: 260
      },
      attachTo: document.body
    })

    const ball = wrapper.get('.fr-floating-ball')
    vi.spyOn(ball.element as HTMLElement, 'getBoundingClientRect').mockReturnValue({
      x: 700,
      y: 260,
      left: 700,
      top: 260,
      right: 742,
      bottom: 302,
      width: 42,
      height: 42,
      toJSON: () => ({})
    } as DOMRect)

    Object.defineProperty(window, 'innerHeight', {
      value: 80,
      configurable: true
    })
    window.dispatchEvent(new Event('resize'))
    await nextTick()

    expect(ball.attributes('style')).toContain('top: 30px')

    wrapper.unmount()
    Object.defineProperty(window, 'innerHeight', {
      value: originalInnerHeight,
      configurable: true
    })
  })
})
