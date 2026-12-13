import { afterEach, describe, expect, it, vi } from 'vitest'
import { customModelString, services } from '@/entrypoints/utils/option'
import {
  appendCustomModelOption,
  buildModelsEndpoint,
  canFetchProviderModels,
  fetchProviderModels,
  getStaticModelOptions
} from '@/entrypoints/utils/modelCatalog'

describe('modelCatalog', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([
    [services.openai, undefined],
    ['custom_anthropic', 'anthropic'],
  ] as const)('does not initialize compatibility for %s model requests', async (service, protocol) => {
    const updateSessionRules = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ data: [{ id: 'test-model' }] }),
    }))
    vi.stubGlobal('browser', {
      runtime: { getURL: () => 'chrome-extension://test-extension/' },
      declarativeNetRequest: { updateSessionRules },
    })
    await expect(fetchProviderModels(service, {
      protocol, token: 'test-token', url: 'https://index-translate.bilibili.com/v1',
    })).resolves.toEqual(['test-model', customModelString])
    expect(updateSessionRules).not.toHaveBeenCalled()
  })

  it.each([
    ['https://index-translate.bilibili.com', undefined],
    ['https://index-translate.bilibili.com/v1/', 'openai'],
    ['https://index-translate.bilibili.com:443/v1/chat/completions?example=1', 'openai'],
  ] as const)('offers only recommended translation models locally for %s', async (url, protocol) => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('browser', undefined)
    await expect(fetchProviderModels('custom_index', { protocol, url })).resolves.toEqual([
      'index-mt-9b', 'index-mt-2b', 'index-mt-35b', customModelString,
    ])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('respects cancellation for the local Index-Translate catalog', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(fetchProviderModels('custom_index', {
      url: 'https://index-translate.bilibili.com/v1', signal: controller.signal,
    })).rejects.toMatchObject({ name: 'AbortError' })
  })

  it.each([
    'https://index-translate.bilibili.com.example/v1',
    'https://index-translate.bilibili.com/proxy/v1',
    'http://index-translate.bilibili.com/v1',
  ])('keeps remote discovery for other endpoints such as %s', async url => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ data: [{ id: 'Index-Translate-35B-A3B' }] }),
    })
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchProviderModels('custom_index', { url })).resolves.toEqual([
      'Index-Translate-35B-A3B', customModelString,
    ])
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('builds model list endpoint from OpenAI-compatible chat URL', () => {
    expect(buildModelsEndpoint('https://api.openai.com/v1/chat/completions')).toBe('https://api.openai.com/v1/models')
    expect(buildModelsEndpoint('https://openrouter.ai/api/v1/chat/completions')).toBe('https://openrouter.ai/api/v1/models')
    expect(buildModelsEndpoint('https://example.com/v1')).toBe('https://example.com/v1/models')
    expect(buildModelsEndpoint('http://localhost:11434/api/generate')).toBe('http://localhost:11434/api/tags')
    expect(buildModelsEndpoint('https://example.com/v1/messages?tenant=demo')).toBe('https://example.com/v1/models?tenant=demo')
  })

  it('keeps custom model option as fallback', () => {
    expect(appendCustomModelOption(['gpt-4o-mini', 'gpt-4o-mini'])).toEqual(['gpt-4o-mini', customModelString])
    expect(getStaticModelOptions(services.openai)).toContain(customModelString)
    expect(getStaticModelOptions(services.deepseek)).toEqual([customModelString])
  })

  it('fetches the current DeepSeek model catalog instead of relying on static model names', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          { id: 'deepseek-v4-flash' },
          { id: 'deepseek-v4-pro' }
        ]
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchProviderModels(services.deepseek, { token: 'test-key' })).resolves.toEqual([
      'deepseek-v4-flash',
      'deepseek-v4-pro',
      customModelString
    ])
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.deepseek.com/models',
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer test-key' }
      })
    )

    vi.unstubAllGlobals()
  })

  it('fetches and normalizes Gemini model names', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        models: [
          { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/embedding-001', supportedGenerationMethods: ['embedContent'] }
        ]
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchProviderModels(services.gemini, { token: 'test-key' })).resolves.toEqual([
      'gemini-2.5-flash',
      customModelString
    ])
    expect(fetchMock).toHaveBeenCalledWith(
      'https://generativelanguage.googleapis.com/v1beta/models?key=test-key',
      expect.objectContaining({ method: 'GET' })
    )

    vi.unstubAllGlobals()
  })

  it('fetches models from a custom OpenAI-compatible provider without requiring a token', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [{ id: 'local-model' }]
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchProviderModels('custom_openai', {
      protocol: 'openai',
      url: 'http://localhost:8080/v1'
    })).resolves.toEqual(['local-model', customModelString])
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8080/v1/models',
      expect.objectContaining({
        method: 'GET',
        headers: {}
      })
    )

    vi.unstubAllGlobals()
  })

  it('uses native Anthropic headers for a custom Anthropic-compatible provider', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [{ id: 'claude-custom' }]
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchProviderModels('custom_anthropic', {
      protocol: 'anthropic',
      url: 'https://gateway.example',
      token: 'anthropic-token'
    })).resolves.toEqual(['claude-custom', customModelString])
    expect(fetchMock).toHaveBeenCalledWith(
      'https://gateway.example/v1/models',
      expect.objectContaining({
        method: 'GET',
        headers: {
          'x-api-key': 'anthropic-token',
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        }
      })
    )

    vi.unstubAllGlobals()
  })

  it('reports supported provider model catalogs', () => {
    expect(canFetchProviderModels(services.openai)).toBe(true)
    expect(canFetchProviderModels('custom_gateway')).toBe(true)
    expect(canFetchProviderModels(services.deepL)).toBe(false)
  })
})
