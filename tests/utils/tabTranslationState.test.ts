import { describe, expect, it, vi } from 'vitest'
import {
  extractActiveTranslationPhase,
  TabTranslationStateStore,
  type SessionStorageAreaLike,
} from '@/entrypoints/utils/tabTranslationState'

function createMemorySessionStorage(initial: Record<string, unknown> = {}) {
  const data: Record<string, unknown> = { ...initial }
  const storageArea: SessionStorageAreaLike = {
    get: vi.fn(async (key: string) => ({ [key]: data[key] })),
    set: vi.fn(async (items: Record<string, unknown>) => {
      Object.assign(data, items)
    }),
  }
  return { data, storageArea }
}

describe('TabTranslationStateStore', () => {
  it('persists active tab translation states and restores them after background restart', async () => {
    const { storageArea } = createMemorySessionStorage()

    const firstLifecycle = new TabTranslationStateStore({ storageArea })
    await firstLifecycle.hydrate()
    firstLifecycle.set(11, 'translated')
    firstLifecycle.set(12, 'pending')
    await firstLifecycle.flushPersistence()

    // Simulate non-persistent MV3 background unload & fresh wakeup
    const restartedLifecycle = new TabTranslationStateStore({ storageArea })
    expect(restartedLifecycle.get(11)).toBeUndefined()
    await expect(restartedLifecycle.resolve(11)).resolves.toBe('translated')
    await expect(restartedLifecycle.resolve(12)).resolves.toBe('pending')

    restartedLifecycle.delete(11)
    await restartedLifecycle.flushPersistence()

    const thirdLifecycle = new TabTranslationStateStore({ storageArea })
    await expect(thirdLifecycle.resolve(11)).resolves.toBeUndefined()
    await expect(thirdLifecycle.resolve(12)).resolves.toBe('pending')
  })

  it('does not let delayed session hydration overwrite concurrent live tab updates or navigations', async () => {
    let resolveGet!: (value: Record<string, unknown>) => void
    const persistedWrites: Array<Record<string, unknown>> = []
    const storageArea: SessionStorageAreaLike = {
      get: vi.fn(() => new Promise<Record<string, unknown>>(resolve => {
        resolveGet = resolve
      })),
      set: vi.fn(async (items: Record<string, unknown>) => {
        persistedWrites.push(items)
      }),
    }

    const store = new TabTranslationStateStore({ storageArea })
    const hydrating = store.hydrate()

    // Tab 1 navigated/restored while hydration was still in-flight; Tab 3 started translating.
    store.delete(1, true)
    store.set(3, 'pending')

    resolveGet({
      'onlytranslate:tab-translation-state': {
        '1': 'translated',
        '2': 'translated',
        invalid: 'translated',
        '4': 'unknown-phase',
      },
    })
    await hydrating
    await store.flushPersistence()

    expect(store.get(1)).toBeUndefined()
    expect(store.get(2)).toBe('translated')
    expect(store.get(3)).toBe('pending')
    expect(store.get(4)).toBeUndefined()
    expect(persistedWrites.at(-1)).toEqual({
      'onlytranslate:tab-translation-state': {
        '2': 'translated',
        '3': 'pending',
      },
    })
  })

  it('falls back to probing the content script when session storage misses and avoids clobbering newer updates', async () => {
    let finishSlowProbe!: (value: { known: true; phase: 'translated' }) => void
    const probeTabPhase = vi.fn((tabId: number) => {
      if (tabId === 21) {
        return Promise.resolve({ known: true as const, phase: extractActiveTranslationPhase({ phase: 'translated' }) })
      }
      if (tabId === 22) {
        return Promise.resolve({ known: true as const, phase: extractActiveTranslationPhase({ phase: 'idle' }) })
      }
      return new Promise<{ known: true; phase: 'translated' }>(resolve => {
        finishSlowProbe = resolve
      })
    })

    const store = new TabTranslationStateStore({ probeTabPhase })

    await expect(store.resolve(21)).resolves.toBe('translated')
    // Cached after probe
    await expect(store.resolve(21)).resolves.toBe('translated')
    expect(probeTabPhase).toHaveBeenCalledTimes(1)

    await expect(store.resolve(22)).resolves.toBeUndefined()
    // Known untranslated tab is cached to avoid redundant probes on repeated tab switches
    await expect(store.resolve(22)).resolves.toBeUndefined()
    expect(probeTabPhase).toHaveBeenCalledTimes(2)

    // Tab 23 starts probing, then navigates (delete) before the stale probe resolves
    const pendingResolution = store.resolve(23)
    await Promise.resolve()
    store.delete(23, true)
    finishSlowProbe({ known: true, phase: 'translated' })

    await expect(pendingResolution).resolves.toBeUndefined()
    expect(store.get(23)).toBeUndefined()
  })
})
