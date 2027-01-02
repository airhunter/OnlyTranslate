import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import wxtConfig from '../../wxt.config'
import { prepareYouTubeEmbedRequest } from '@/entrypoints/video/youtubeEmbedRequest'

describe('Safari compatibility and YouTube embed request rules', () => {
  const updateSessionRules = vi.fn()

  beforeEach(() => {
    updateSessionRules.mockReset().mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('uses extension ID origin as Referer on Chromium browsers', async () => {
    vi.stubGlobal('browser', {
      runtime: {
        getURL: () => 'chrome-extension://onlytranslateid/',
        getManifest: () => ({ homepage_url: 'https://onlytranslate.top/' }),
      },
      declarativeNetRequest: { updateSessionRules },
    })

    await prepareYouTubeEmbedRequest('chrome')

    expect(updateSessionRules).toHaveBeenCalledOnce()
    const rule = updateSessionRules.mock.calls[0][0].addRules[0]
    expect(rule.action.requestHeaders).toEqual([
      { header: 'referer', operation: 'set', value: 'https://onlytranslateid/' },
    ])
    expect(rule.condition.initiatorDomains).toEqual(['onlytranslateid'])
  })

  it.each([
    ['firefox', 'moz-extension://firefox-uuid/'],
    ['safari', 'safari-web-extension://safari-uuid/'],
  ])('uses product homepage_url as Referer when runtime hostname is a UUID (%s)', async (targetBrowser, runtimeUrl) => {
    vi.stubGlobal('browser', {
      runtime: {
        getURL: () => runtimeUrl,
        getManifest: () => ({ homepage_url: 'https://onlytranslate.top/' }),
      },
      declarativeNetRequest: { updateSessionRules },
    })

    await prepareYouTubeEmbedRequest(targetBrowser)

    expect(updateSessionRules).toHaveBeenCalledOnce()
    const rule = updateSessionRules.mock.calls[0][0].addRules[0]
    expect(rule.action.requestHeaders).toEqual([
      { header: 'referer', operation: 'set', value: 'https://onlytranslate.top/' },
    ])
    expect(rule.condition.initiatorDomains).toEqual([new URL(runtimeUrl).hostname])
  })

  it('configures Safari MV3 manifest without unsupported tts/offscreen permissions and uses event-page background scripts', () => {
    const manifestFactory = wxtConfig.manifest as (env: {
      browser: string
      manifestVersion: 2 | 3
      mode: string
      command: 'build' | 'serve'
    }) => Record<string, any>

    const safariManifest = manifestFactory({
      browser: 'safari',
      manifestVersion: 3,
      mode: 'production',
      command: 'build',
    })

    expect(safariManifest.permissions).not.toContain('tts')
    expect(safariManifest.permissions).not.toContain('offscreen')
    expect(safariManifest.permissions).toEqual(expect.arrayContaining([
      'storage',
      'contextMenus',
      'scripting',
      'declarativeNetRequestWithHostAccess',
      'alarms',
      'unlimitedStorage',
    ]))
    expect(safariManifest.browser_specific_settings).toEqual({
      safari: {
        strict_min_version: '17.4',
      },
    })

    const manifestHook = (wxtConfig.hooks as Record<string, ((wxt: any, manifest: any) => void) | undefined> | undefined)?.['build:manifestGenerated']
    expect(manifestHook).toBeTypeOf('function')

    const generatedSafariManifest: Record<string, any> = {
      ...safariManifest,
      background: {
        service_worker: 'background.js',
      },
    }
    manifestHook?.(
      { config: { browser: 'safari', manifestVersion: 3 } },
      generatedSafariManifest,
    )
    expect(generatedSafariManifest.background).toEqual({
      scripts: ['background.js'],
    })

    const generatedChromeManifest: Record<string, any> = {
      background: {
        service_worker: 'background.js',
      },
    }
    manifestHook?.(
      { config: { browser: 'chrome', manifestVersion: 3 } },
      generatedChromeManifest,
    )
    expect(generatedChromeManifest.background).toEqual({
      service_worker: 'background.js',
    })
  })
})
