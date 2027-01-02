import type { PageTranslationStatus } from './pageTranslationStatus'

export type TabTranslationPhase = 'pending' | 'translated'

const DEFAULT_STORAGE_KEY = 'onlytranslate:tab-translation-state'

export interface SessionStorageAreaLike {
  get(keys: string): Promise<Record<string, unknown>>
  set(items: Record<string, unknown>): Promise<void>
}

export type TabPhaseProbeResult =
  | { known: true; phase: TabTranslationPhase | undefined }
  | { known: false }

export interface TabTranslationStateStoreOptions {
  storageArea?: SessionStorageAreaLike
  storageKey?: string
  probeTabPhase?: (tabId: number) => Promise<TabPhaseProbeResult>
  onError?: (error: unknown) => void
}

function isTabTranslationPhase(value: unknown): value is TabTranslationPhase {
  return value === 'pending' || value === 'translated'
}

export function extractActiveTranslationPhase(status: Partial<PageTranslationStatus> | undefined): TabTranslationPhase | undefined {
  return isTabTranslationPhase(status?.phase) ? status.phase : undefined
}

export class TabTranslationStateStore {
  private readonly storageArea?: SessionStorageAreaLike
  private readonly storageKey: string
  private readonly probeTabPhase?: (tabId: number) => Promise<TabPhaseProbeResult>
  private readonly onError?: (error: unknown) => void
  private readonly stateMap = new Map<number, TabTranslationPhase>()
  private readonly knownUntranslatedTabs = new Set<number>()
  private readonly touchedBeforeHydration = new Set<number>()
  private readonly tabEpochs = new Map<number, number>()
  private hydrated = false
  private hydrationPromise: Promise<void> | null = null
  private persistQueue: Promise<void> = Promise.resolve()

  constructor(options: TabTranslationStateStoreOptions = {}) {
    this.storageArea = options.storageArea
    this.storageKey = options.storageKey ?? DEFAULT_STORAGE_KEY
    this.probeTabPhase = options.probeTabPhase
    this.onError = options.onError
  }

  get(tabId: number): TabTranslationPhase | undefined {
    return this.stateMap.get(tabId)
  }

  set(tabId: number, phase: TabTranslationPhase): void {
    this.bumpEpoch(tabId)
    if (!this.hydrated) this.touchedBeforeHydration.add(tabId)
    this.knownUntranslatedTabs.delete(tabId)
    if (this.stateMap.get(tabId) === phase && this.hydrated) return
    this.stateMap.set(tabId, phase)
    this.schedulePersist()
  }

  delete(tabId: number, markKnownUntranslated = false): void {
    this.bumpEpoch(tabId)
    if (!this.hydrated) this.touchedBeforeHydration.add(tabId)
    if (markKnownUntranslated) this.knownUntranslatedTabs.add(tabId)
    else this.knownUntranslatedTabs.delete(tabId)
    const existed = this.stateMap.delete(tabId)
    if (existed || !this.hydrated) {
      this.schedulePersist()
    }
  }

  hydrate(): Promise<void> {
    if (this.hydrated) return Promise.resolve()
    if (this.hydrationPromise) return this.hydrationPromise

    if (!this.storageArea) {
      this.hydrated = true
      this.touchedBeforeHydration.clear()
      return Promise.resolve()
    }

    const storageArea = this.storageArea
    this.hydrationPromise = storageArea
      .get(this.storageKey)
      .then(result => {
        const rawRecord = result?.[this.storageKey]
        if (rawRecord && typeof rawRecord === 'object') {
          for (const [rawTabId, rawPhase] of Object.entries(rawRecord as Record<string, unknown>)) {
            const tabId = Number(rawTabId)
            if (!Number.isInteger(tabId) || tabId < 0 || !isTabTranslationPhase(rawPhase)) continue
            if (this.touchedBeforeHydration.has(tabId) || this.stateMap.has(tabId)) continue
            this.stateMap.set(tabId, rawPhase)
          }
        }
      })
      .catch(error => {
        this.onError?.(error)
      })
      .finally(() => {
        const hadConcurrentMutations = this.touchedBeforeHydration.size > 0
        this.hydrated = true
        this.touchedBeforeHydration.clear()
        if (hadConcurrentMutations) {
          this.enqueuePersistWrite()
        }
      })

    return this.hydrationPromise
  }

  async resolve(tabId: number): Promise<TabTranslationPhase | undefined> {
    await this.hydrate()
    const existing = this.stateMap.get(tabId)
    if (existing !== undefined) return existing
    if (this.knownUntranslatedTabs.has(tabId) || !this.probeTabPhase) return undefined

    const epochBeforeProbe = this.getEpoch(tabId)
    try {
      const probe = await this.probeTabPhase(tabId)
      if (this.getEpoch(tabId) !== epochBeforeProbe) {
        return this.stateMap.get(tabId)
      }
      if (!probe.known) return undefined
      if (probe.phase) {
        this.set(tabId, probe.phase)
        return probe.phase
      }
      this.knownUntranslatedTabs.add(tabId)
      return undefined
    } catch (error) {
      this.onError?.(error)
      return this.stateMap.get(tabId)
    }
  }

  flushPersistence(): Promise<void> {
    return this.persistQueue
  }

  private getEpoch(tabId: number): number {
    return this.tabEpochs.get(tabId) ?? 0
  }

  private bumpEpoch(tabId: number): void {
    this.tabEpochs.set(tabId, this.getEpoch(tabId) + 1)
  }

  private serialize(): Record<string, TabTranslationPhase> {
    const serialized: Record<string, TabTranslationPhase> = {}
    for (const [tabId, phase] of this.stateMap.entries()) {
      serialized[String(tabId)] = phase
    }
    return serialized
  }

  private schedulePersist(): void {
    if (!this.storageArea) return
    if (!this.hydrated) {
      void this.hydrate()
      return
    }
    this.enqueuePersistWrite()
  }

  private enqueuePersistWrite(): void {
    if (!this.storageArea) return
    const storageArea = this.storageArea
    this.persistQueue = this.persistQueue
      .then(() => storageArea.set({ [this.storageKey]: this.serialize() }))
      .catch(error => {
        this.onError?.(error)
      })
  }
}
