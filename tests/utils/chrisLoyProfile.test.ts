import { afterEach, describe, expect, it } from 'vitest'

import { afterBilingualAppendCompatFn } from '@/entrypoints/main/compat'
import { restoreAllBilingualLayouts } from '@/entrypoints/main/translationLayout'

const HEADER_HTML = `<main class="Post_post__jg_rE"><div class="Post_post_header_container__m7anS">
  <div id="header" class="Post_post_header__XWlam" style="position:relative;min-height:256px">
    <h1 id="title" style="position:absolute;bottom:96px">The AI coding trap</h1>
    <h5 id="series" style="position:absolute;bottom:64px">Part of <a href="/series/ai-coding">AI coding and software</a></h5>
    <div id="date" class="Post_post_date__qrbnN" style="position:absolute;bottom:4px">28th September 2025 - 9 minute read</div>
    <img id="image" src="/images/2025/mousetrap.png" alt="" style="position:absolute;top:0;left:0">
  </div>
</div><div class="Post_last_post__HTy9Z"><h5 id="previous">Previously: Will AI replace software?</h5></div></main>`

describe('chrisloy.dev profile', () => {
  afterEach(() => {
    restoreAllBilingualLayouts()
    document.body.innerHTML = ''
  })

  function appendTranslation(id: string) {
    const node = document.getElementById(id)!
    const insertion = document.createElement('span')
    const translation = document.createElement('span')
    insertion.appendChild(translation)
    node.appendChild(insertion)
    afterBilingualAppendCompatFn['chrisloy.dev'](node, translation, node, insertion)
  }

  it('stacks the bottom-anchored post header text in normal flow after a translation is inserted', () => {
    document.body.innerHTML = HEADER_HTML
    appendTranslation('series')

    const header = document.getElementById('header')!
    expect(header.style.getPropertyValue('display')).toBe('flex')
    expect(header.style.getPropertyValue('flex-direction')).toBe('column')
    expect(header.style.getPropertyValue('justify-content')).toBe('flex-end')
    for (const id of ['title', 'series', 'date']) {
      const item = document.getElementById(id)!
      expect(item.style.getPropertyValue('position')).toBe('relative')
      expect(item.style.getPropertyValue('bottom')).toBe('auto')
    }
    expect(document.getElementById('image')!.style.getPropertyValue('position')).toBe('absolute')
  })

  it('restores the original header layout and leaves other post sections unchanged', () => {
    document.body.innerHTML = HEADER_HTML
    const original = document.getElementById('header')!.outerHTML
    appendTranslation('previous')
    expect(document.getElementById('header')!.outerHTML).toBe(original)

    appendTranslation('title')
    restoreAllBilingualLayouts()
    document.querySelectorAll('#title > span').forEach(span => span.remove())
    document.querySelectorAll('#previous > span').forEach(span => span.remove())
    expect(document.getElementById('header')!.outerHTML).toBe(original)
  })
})
