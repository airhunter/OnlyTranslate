import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { createAppI18n } from '@/entrypoints/utils/i18n'
import { Config } from '@/entrypoints/utils/model'

const mocks = vi.hoisted(() => ({ config: undefined as any }))
vi.mock('@/composables/useConfig', () => ({ useConfig: () => ({ config: mocks.config }) }))
vi.mock('webextension-polyfill', () => ({ default: { tabs: { query: vi.fn() } } }))
vi.mock('@/entrypoints/utils/ttsClient', () => ({ speakText: vi.fn(), stopTts: vi.fn() }))

import InteractionGroup from '@/components/options/InteractionGroup.vue'

describe('video subtitle hotkey setting', () => {
  beforeEach(() => { mocks.config = ref(new Config()) })

  it('defaults to Alt+V and warns only while another shortcut uses the same keys', async () => {
    expect(mocks.config.value.videoSubtitleHotkey).toBe('Alt+V')
    const wrapper = mount(InteractionGroup, { shallow: true, global: { plugins: [createAppI18n('zh-CN')] } })
    expect(wrapper.text()).toContain('视频字幕快捷键')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)

    mocks.config.value.floatingBallHotkey = 'custom'
    mocks.config.value.customFloatingBallHotkey = 'alt+v'
    await nextTick()
    expect(wrapper.get('[role="alert"]').text()).toContain('页面翻译快捷键')

    mocks.config.value.videoSubtitleHotkey = 'none'
    await nextTick()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
