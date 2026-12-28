<template>
  <div v-if="visible" class="translation-failure" role="alert">
    <span>{{ message }}</span>
    <button v-if="!status.running" type="button" @click="emit('retry')">{{ t(rateLimited ? 'translationFailure.continue' : 'translationFailure.retry') }}</button>
    <button type="button" @click="openSettings">{{ t(rateLimited ? 'translationFailure.switchService' : 'common.settings') }}</button>
    <button type="button" class="translation-failure__close" :aria-label="t('translationFailure.dismiss')" @click="dismissed = true">×</button>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import browser from 'webextension-polyfill'
import type { Config } from '@/entrypoints/utils/model'
import { formatTranslationFailure, type TranslationFailureReason } from '@/entrypoints/utils/translationFailure'

const props = defineProps<{
  status: { failed: number, running: boolean, failureReason?: TranslationFailureReason, retryAfterSeconds?: number }
  config: Config
}>()
const emit = defineEmits<{ retry: [] }>()

const { t } = useI18n()
const dismissed = ref(false)
const visible = computed(() => props.status.failed > 0 && Boolean(props.status.failureReason) && !dismissed.value)
const rateLimited = computed(() => props.status.failureReason === 'rateLimit')
const message = computed(() => props.status.failureReason
  ? formatTranslationFailure(props.status.failureReason, props.config, t, {
      retryAfterSeconds: props.status.retryAfterSeconds,
      paused: true,
    })
  : '')

// 关闭后只在本页有效；重试或换页会重新计数，再失败时重新提示。
watch(() => props.status.failed, failed => {
  if (!failed) dismissed.value = false
})

function openSettings(): void {
  void browser.runtime.openOptionsPage()
}
</script>

<style scoped>
.translation-failure { position: fixed; z-index: 11; top: 72px; left: 50%; display: flex; max-width: min(720px, calc(100vw - 32px)); align-items: center; gap: 8px; padding: 8px 8px 8px 14px; border: 1px solid #ecd2a4; border-radius: 10px; background: #fffaf0; color: #8a5a10; font-size: 13px; line-height: 1.5; box-shadow: 0 10px 28px rgb(31 38 50 / 16%); transform: translateX(-50%); }
.translation-failure span { min-width: 0; margin-right: 4px; }
.translation-failure button { flex: none; padding: 4px 10px; border: 1px solid currentcolor; border-radius: 7px; background: transparent; color: inherit; font-size: 12px; cursor: pointer; }
.translation-failure button:hover { background: rgb(164 106 18 / 10%); }
.translation-failure .translation-failure__close { padding: 2px 7px; border-color: transparent; font-size: 17px; line-height: 1.2; }
:global(.dark .translation-failure) { border-color: #6b5226; background: #2c2619; color: #f0cd8c; }
</style>
