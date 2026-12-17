import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

const vite = await createServer({
  configFile: false, appType: 'custom', logLevel: 'silent',
  cacheDir: 'node_modules/.vite-home-notice-strip-test',
  server: { middlewareMode: true },
})
after(() => vite.close())
const { HomeV4ProgramNoticeStrip } = await vite.ssrLoadModule('/src/components/sample/home-v4/HomeV4ProgramNoticeStrip.tsx')
const { SampleLanguageContext } = await vite.ssrLoadModule('/src/features/sample-language/useSampleLanguage.ts')
const { SiteEditorContext } = await vite.ssrLoadModule('/src/components/site-editor/useSiteEditor.ts')
const { translateEnglish } = await vite.ssrLoadModule('/src/features/sample-language/englishRegistry.ts')
const css = await readFile(new URL('./HomeV4PerformanceCarousel.css', import.meta.url), 'utf8')
const preview = await readFile(new URL('../../home/PerformanceNewsPreview.tsx', import.meta.url), 'utf8')

function notice(id, changes = {}) {
  return {
    id, title: 'CMS ' + id, created_at: '2098-06-10T12:00:00Z',
    is_visible: true, is_important: false, category: 'rehearsal', ...changes,
  }
}

function render(notices) {
  return renderToStaticMarkup(createElement(MemoryRouter, null,
    createElement(HomeV4ProgramNoticeStrip, {
      notices, panelTitle: 'CMS panel', panelButtonLabel: 'CMS all',
      emptyTitle: 'CMS empty', emptyDescription: 'CMS description',
      emptyButtonLabel: 'CMS archive',
    }),
  ))
}

const detailIds = html => [...html.matchAll(/href="\/notices\/([^"]+)"/g)].map(match => match[1])

test('legacy English notice headings and region labels change independently of actual programme notes', () => {
  const labelKey = 'home.fixed.HomeV4ProgramNoticeStrip.0fc2f8b46a'
  for (const [saved, expected] of [['Programme notes', 'Notices'], ['Choir updates', 'Choir updates']]) {
    const html = renderToStaticMarkup(createElement(MemoryRouter, null,
      createElement(SampleLanguageContext, { value: {
        enabled: true, isSample: false, language: 'en', translate: translateEnglish, href: href => href,
      } }, createElement(SiteEditorContext, { value: {
        device: 'desktop', documents: {}, isPreview: false,
        copy: (_page, key, fallback) => key === labelKey ? saved : fallback,
      } }, createElement(HomeV4ProgramNoticeStrip, { notices: [], panelTitle: saved }))),
    ))
    assert.ok(html.includes(`aria-label="${expected}"`))
    assert.ok(html.includes(`<h3>${expected}</h3>`))
  }
  assert.equal(translateEnglish('프로그램 노트'), 'Programme notes')
})

test('the notice strip caps public records after filtering, and preserves their supplied order and metadata', () => {
  const html = render([
    notice('private', { is_visible: false, is_important: true }),
    notice('priority', { is_important: true }),
    notice('rehearsal'),
    notice('audition', { category: 'join' }),
    notice('fourth'),
  ])
  assert.deepEqual(detailIds(html), ['priority', 'rehearsal', 'audition'])
  for (const text of ['CMS panel', 'CMS all', '중요 안내', '연습 안내', '모집 안내']) {
    assert.ok(html.includes(text), 'Missing notice content: ' + text)
  }
  assert.equal((html.match(/<time dateTime="2098-06-10T12:00:00Z"/gi) ?? []).length, 3)
  assert.doesNotMatch(html, /CMS private|CMS fourth|CMS empty/)
})

test('a single long announcement is a single complete link with no filler entries', () => {
  const title = '합창단 정기연주회 안내 '.repeat(20).trim()
  const html = render([notice('only', { title })])
  assert.deepEqual(detailIds(html), ['only'])
  assert.ok(html.includes(title))
  assert.equal((html.match(/class="home-v4-program-note__item"/g) ?? []).length, 1)
  assert.match(html, /href="\/notices"/)
  assert.doesNotMatch(html, /CMS empty|CMS archive|…/)
})

test('an empty or private-only feed retains the editable empty message and notice archive actions', () => {
  for (const feed of [[], [notice('private', { is_visible: false })]]) {
    const html = render(feed)
    assert.match(html, /data-empty="true"/)
    assert.deepEqual(detailIds(html), [])
    assert.doesNotMatch(html, /CMS private|<time|home-v4-program-note__items/)
    assert.equal((html.match(/href="\/notices"/g) ?? []).length, 2)
    for (const text of ['CMS panel', 'CMS all', 'CMS empty', 'CMS description', 'CMS archive']) {
      assert.ok(html.includes(text))
    }
  }
})

test('desktop concert and notice columns align while the responsive presentation keeps its own news reader', () => {
  assert.match(preview, /useHomeResponsiveViewport\(\) === 'desktop'/)
  assert.match(preview, /if \(useFigmaDesktopLayout\)[\s\S]*?<HomeV4ProgramNoticeStrip[\s\S]*?notices=\{visibleNotices/)
  assert.match(preview, /if \(useEditorialResponsiveLayout\)[\s\S]*?<ResponsiveConcertNews[\s\S]*?notices=\{visibleNotices\}/)
  assert.match(css, /\.concert-edition,\s*\.home-v4-performance-notice-wrap\s*\{[^}]*width:\s*var\(--edition-width\)/)
  assert.match(css, /\.home-v4-program-note__items,\s*\.home-v4-program-note__empty\s*\{[^}]*grid-column:\s*2/)
  assert.match(css, /\.home-v4-program-note__all\s*\{[^}]*grid-column:\s*3/)
  assert.match(css, /\.home-v4-program-note a:focus-visible\s*\{[^}]*outline:/)
  assert.doesNotMatch(css, /\.home-v4-program-note__item(?: strong)?\s*\{[^}]*(?:white-space:\s*nowrap|overflow:\s*hidden|line-clamp:)/)
})
