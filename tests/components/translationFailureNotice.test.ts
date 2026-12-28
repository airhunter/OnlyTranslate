import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const openOptionsPage = vi.hoisted(() => vi.fn())
vi.mock('webextension-polyfill', () => ({ default: { runtime: { openOptionsPage } } }))

import TranslationFailureNotice from '@/components/TranslationFailureNotice.vue'
import { createAppI18n } from '@/entrypoints/utils/i18n'

describe('TranslationFailureNotice', () => {
  it('explains the failure, offers actions, and returns after a new failure', async () => {
    const failed = { failed: 3, running: false, failureReason: 'rateLimit' as const }
    const wrapper = mount(TranslationFailureNotice, {
      props: { status: { failed: 0, running: true }, config: { service: 'google', customProviders: [] } as never },
      global: { plugins: [createAppI18n('zh-CN')] },
    })
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)

    await wrapper.setProps({ status: { ...failed, running: true } })
    expect(wrapper.text()).toContain('Google 翻译：厂商服务限流')
    expect(wrapper.findAll('button')).toHaveLength(2)

    await wrapper.setProps({ status: failed })
    const [retry, settings, close] = wrapper.findAll('button')
    await retry.trigger('click')
    await settings.trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
    expect(openOptionsPage).toHaveBeenCalledTimes(1)

    await close.trigger('click')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    await wrapper.setProps({ status: { failed: 0, running: true } })
    await wrapper.setProps({ status: failed })
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
  })
})
