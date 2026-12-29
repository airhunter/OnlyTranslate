import { afterEach, describe, expect, it, vi } from 'vitest'
import { testConnection } from '@/entrypoints/utils/testConnection'

const baseConfig = () => ({
  token: {} as Record<string, string>,
  proxy: {} as Record<string, string>,
  model: { deepseek: 'deepseek-v4-flash' },
  customModel: {} as Record<string, string>,
  customProviders: [] as Array<{
    id: string
    name: string
    protocol?: 'openai' | 'anthropic'
    url: string
    token: string
    model: string
    customModel: string
  }>,
})

describe('testConnection result codes', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns stable localizable codes for validation failures', async () => {
    await expect(testConnection('unknown-service', baseConfig())).resolves.toMatchObject({
      success: false,
      code: 'unsupported',
    })
    await expect(testConnection('deepseek', baseConfig())).resolves.toMatchObject({
      success: false,
      code: 'missing-token',
    })

    const config = baseConfig()
    config.customProviders.push({
      id: 'custom_test',
      name: 'Test',
      url: '',
      token: '',
      model: 'custom-model',
      customModel: '',
    })
    await expect(testConnection('custom_test', config)).resolves.toMatchObject({
      success: false,
      code: 'missing-url',
    })
  })

  it('tests Microsoft through the unauthenticated Edge text endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue([{ translations: [{ text: '你好' }] }]),
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(testConnection('microsoft', baseConfig())).resolves.toEqual({
      success: true,
      code: 'success',
      translatedText: '你好',
    })

    expect(fetchMock).toHaveBeenCalledOnce()
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(
      'https://edge.microsoft.com/translate/translatetext?from=&to=zh-Hans&isEnterpriseClient=false',
    )
    expect(init.headers).not.toHaveProperty('Authorization')
    expect(JSON.parse(String(init.body))).toEqual(['hello'])
  })

  it('includes Microsoft endpoint status details when the connection test fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      statusText: 'Not Found',
      text: vi.fn().mockResolvedValue('endpoint unavailable'),
    }))

    await expect(testConnection('microsoft', baseConfig())).resolves.toEqual({
      success: false,
      code: 'request-failed',
      detail: '404 Not Found endpoint unavailable',
    })
  })

  it.each([
    [401, 'auth-failed'],
    [404, 'not-found'],
    [500, 'request-failed'],
  ] as const)('maps HTTP %s to %s', async (status, code) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status,
      statusText: 'Test error',
      text: vi.fn().mockResolvedValue('provider detail'),
    }))
    const config = baseConfig()
    config.token.deepseek = 'configured-token'

    await expect(testConnection('deepseek', config)).resolves.toMatchObject({ success: false, code })
  })

  it('distinguishes timeouts, network errors, and successful translations', async () => {
    const config = baseConfig()
    config.token.deepseek = 'configured-token'

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('aborted', 'AbortError')))
    await expect(testConnection('deepseek', config)).resolves.toMatchObject({ success: false, code: 'timeout' })

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    await expect(testConnection('deepseek', config)).resolves.toMatchObject({
      success: false,
      code: 'network-error',
      detail: 'offline',
    })

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ choices: [{ message: { content: '你好' } }] }),
    }))
    await expect(testConnection('deepseek', config)).resolves.toEqual({
      success: true,
      code: 'success',
      translatedText: '你好',
    })
  })

  it('completes custom OpenAI URLs before testing the connection', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ choices: [{ message: { content: '你好' } }] }),
    })
    vi.stubGlobal('fetch', fetchMock)
    const config = baseConfig()
    config.customProviders.push({
      id: 'custom_openai',
      name: 'OpenAI gateway',
      protocol: 'openai',
      url: 'https://gateway.example/v1',
      token: 'openai-token',
      model: 'gpt-test',
      customModel: '',
    })

    await expect(testConnection('custom_openai', config)).resolves.toMatchObject({
      success: true,
      translatedText: '你好',
    })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://gateway.example/v1/chat/completions')
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer openai-token',
    })
  })

  it('uses native Anthropic headers, payload, response parsing, and URL completion', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({
        content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '你好' }],
      }),
    })
    vi.stubGlobal('fetch', fetchMock)
    const config = baseConfig()
    config.customProviders.push({
      id: 'custom_anthropic',
      name: 'Anthropic gateway',
      protocol: 'anthropic',
      url: 'https://gateway.example',
      token: 'anthropic-token',
      model: 'claude-test',
      customModel: '',
    })

    await expect(testConnection('custom_anthropic', config)).resolves.toEqual({
      success: true,
      code: 'success',
      translatedText: '你好',
    })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://gateway.example/v1/messages')
    expect(init.headers).toMatchObject({
      'x-api-key': 'anthropic-token',
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    })
    expect(init.headers).not.toHaveProperty('Authorization')
    expect(JSON.parse(String(init.body))).toMatchObject({
      model: 'claude-test',
      max_tokens: 4096,
      system: expect.any(String),
      messages: [{ role: 'user', content: 'hello' }],
    })
  })

  it('does not initialize Custom Provider compatibility for a built-in OpenAI connection test', async () => {
    const updateSessionRules = vi.fn().mockResolvedValue(undefined)
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: '你好' } }] }),
    })
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('browser', {
      runtime: { getURL: () => 'chrome-extension://test-extension/' },
      declarativeNetRequest: { updateSessionRules },
    })
    const config = baseConfig()
    config.token.openai = 'test-token'
    config.proxy.openai = 'https://index-translate.bilibili.com/v1/chat/completions'
    await expect(testConnection('openai', config)).resolves.toMatchObject({ success: true })
    expect(updateSessionRules).not.toHaveBeenCalled()
  })

  it.each(['microsoft', 'deepseek', 'deepL', 'claude'])('rejects an empty %s response even on HTTP 200', async service => {
    const config = baseConfig()
    config.token[service] = 'configured-token'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }))
    await expect(testConnection(service, config)).resolves.toEqual({
      success: false, code: 'invalid-translation',
    })
  })

  it.each(['hello', '   ', 'Hello, world!'])('rejects untranslated or blank test text %j', async text => {
    const config = baseConfig()
    config.token.deepseek = 'test-token'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(text)))
    await expect(testConnection('deepseek', config)).resolves.toEqual({
      success: false, code: 'invalid-translation',
    })
  })

  it('tests Gemini with its native address, payload, and response format', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text: '你好' }] } }]
    }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const config = {
      token: { gemini: 'test-key' }, proxy: {} as Record<string, string>, model: { gemini: 'gemini-4-hydrogen' }
    }
    await expect(testConnection('gemini', config)).resolves.toEqual({
      success: true, code: 'success', translatedText: '你好'
    })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=test-key')
    expect(init.headers).not.toHaveProperty('Authorization')
    const body = JSON.parse(init.body)
    expect(body).toMatchObject({
      generationConfig: { thinkingConfig: { thinkingLevel: 'low' } },
      contents: [{ role: 'user', parts: [{ text: 'hello' }] }],
    })
    expect(body).not.toHaveProperty('messages')

    config.proxy.gemini = 'https://gateway.example/gemini'
    await expect(testConnection('gemini', config)).resolves.toMatchObject({ success: true })
    expect(fetchMock.mock.calls[1][0]).toBe('https://gateway.example/gemini')
  })

  it('uses the custom Gemini model and asks for one when it is missing', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: '你好' }] } }]
    }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const config = { token: { gemini: 'test-key' }, proxy: {}, model: { gemini: '自定义模型' } }
    await expect(testConnection('gemini', config)).resolves.toMatchObject({ code: 'missing-model' })
    expect(fetchMock).not.toHaveBeenCalled()
    await expect(testConnection('gemini', { ...config, customModel: { gemini: 'gemini-custom' } }))
      .resolves.toMatchObject({ success: true })
    expect(fetchMock.mock.calls[0][0]).toContain('/models/gemini-custom:generateContent')
  })

  it('tests MiniMax at its translation address and reports errors returned with status 200', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: '你好' } }], base_resp: { status_code: 0, status_msg: '' }
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        base_resp: { status_code: 1004, status_msg: 'login fail' }
      }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const config = { token: { minimax: 'test-key' }, proxy: {}, model: { minimax: 'chatcompletion_v2' } }
    await expect(testConnection('minimax', config)).resolves.toMatchObject({ success: true })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.minimax.chat/v1/text/chatcompletion_v2')
    expect(init.headers.Authorization).toBe('Bearer test-key')
    expect(JSON.parse(init.body).model).toBe('MiniMax-Text-01')
    await expect(testConnection('minimax', config)).resolves.toEqual({
      success: false, code: 'request-failed', detail: '1004 login fail'
    })
  })

  it('does not send an output limit that newer OpenAI models reject', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: '你好' } }]
    }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(testConnection('openai', {
      token: { openai: 'test-token' }, proxy: {}, model: { openai: 'gpt-6-luna' }
    })).resolves.toMatchObject({ success: true })
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.model).toBe('gpt-6-luna')
    expect(body).not.toHaveProperty('max_tokens')
    expect(body).not.toHaveProperty('max_completion_tokens')
  })

  it('distinguishes a malformed response from a network error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>Unavailable</html>')))
    await expect(testConnection('microsoft', baseConfig())).resolves.toEqual({
      success: false, code: 'invalid-translation',
    })
  })

  const indexConfig = (customModel = 'index-mt-9b', updateSessionRules = vi.fn().mockResolvedValue(undefined)) => {
    vi.stubGlobal('browser', {
      runtime: { getURL: () => 'chrome-extension://test-extension/' },
      declarativeNetRequest: { updateSessionRules },
    })
    const config = baseConfig()
    config.customProviders.push({
      id: 'custom_index', name: 'Translation', protocol: 'openai',
      url: 'https://index-translate.bilibili.com/v1', token: '',
      model: '自定义模型', customModel,
    })
    return config
  }

  const response = (content: unknown) => ({
    ok: true, json: async () => ({ choices: [{ message: { content } }] }),
  })

  it('does not fall back to a different model for a blank Index-Translate selection', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(testConnection('custom_index', indexConfig('  '))).resolves.toEqual({
      success: false, code: 'missing-model',
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('checks actual single and batch prompts with keyless Index-Translate compatibility', async () => {
    vi.resetModules()
    const { testConnection } = await import('@/entrypoints/utils/testConnection')
    const updateSessionRules = vi.fn().mockResolvedValue(undefined)
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response('苹果是红色的。'))
      .mockResolvedValueOnce(response('["天空蔚蓝。","草地翠绿。"]'))
    vi.stubGlobal('fetch', fetchMock)
    await expect(testConnection('custom_index', indexConfig('index-mt-9b', updateSessionRules))).resolves.toMatchObject({
      success: true, translatedText: '苹果是红色的。', batchVerified: true,
    })
    expect(updateSessionRules.mock.invocationCallOrder[0]).toBeLessThan(fetchMock.mock.invocationCallOrder[0])
    expect(fetchMock).toHaveBeenCalledTimes(2)
    for (const [url, init] of fetchMock.mock.calls) {
      expect(url).toBe('https://index-translate.bilibili.com/v1/chat/completions')
      expect(init.headers).not.toHaveProperty('Authorization')
      expect(JSON.parse(init.body).model).toBe('index-mt-9b')
      expect(init.signal).toBe(fetchMock.mock.calls[0][1].signal)
    }
    const [single, batch] = fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body))
    expect(single.messages[1].content).toContain('The apple is red.')
    expect(batch.messages[1].content).toContain('"targetTexts"')
    expect(batch.messages[1].content).toContain('The sky is blue.')
    expect(batch.messages[1].content).toContain('The grass is green.')
  })

  it.each([null, '  ', '你好', 'The apple is red.', 'Der Apfel ist rot.'])('rejects an unusable single translation %j', async text => {
    const fetchMock = vi.fn().mockResolvedValue(response(text))
    vi.stubGlobal('fetch', fetchMock)
    await expect(testConnection('custom_index', indexConfig('Index-Nailong-2B'))).resolves.toEqual({
      success: false, code: 'invalid-translation',
    })
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it.each([
    '天空是蓝色的。草是绿色的。',
    '["蓝天"]',
    '["蓝天",""]',
    '["绿草","蓝天"]',
    '["蓝色","绿色"]',
    '["The sky is blue.","The grass is green."]',
    null,
  ])('fails when only the single translation works and batch returns %j', async text => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response('這顆蘋果很紅。'))
      .mockResolvedValueOnce(response(text))
    vi.stubGlobal('fetch', fetchMock)
    const config = indexConfig('Index-Translate-35B-A3B')
    config.customProviders[0].protocol = undefined
    await expect(testConnection('custom_index', config)).resolves.toEqual({
      success: false, code: 'invalid-batch',
    })
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).model).toBe('Index-Translate-35B-A3B')
  })

  it('preserves HTTP errors from the batch test', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response('苹果是红色的。'))
      .mockResolvedValueOnce({ ok: false, status: 429, statusText: 'Too Many Requests', text: async () => '' })
    vi.stubGlobal('fetch', fetchMock)
    await expect(testConnection('custom_index', indexConfig())).resolves.toEqual({
      success: false, code: 'request-failed', detail: '429 Too Many Requests',
    })
  })
})
