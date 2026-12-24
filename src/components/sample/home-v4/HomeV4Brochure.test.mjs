import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

const vite = await createServer({
  configFile: false, appType: 'custom', logLevel: 'silent',
  cacheDir: 'node_modules/.vite-home-brochure-test',
  server: { middlewareMode: true },
})
after(() => vite.close())
const { HomeV4PerformanceCarousel } = await vite.ssrLoadModule(
  '/src/components/sample/home-v4/HomeV4PerformanceCarousel.tsx',
)
const { SampleLanguageContext } = await vite.ssrLoadModule('/src/features/sample-language/useSampleLanguage.ts')
const component = await readFile(new URL('./HomeV4PerformanceCarousel.tsx', import.meta.url), 'utf8')

function render(language, program = [], poster = 'https://example.org/spring.webp') {
  const locale = {
    enabled: true, language, isSample: false,
    href: path => path, translate: text => text,
  }
  const concert = {
    id: 'spring', title: '봄 연주회 · Spring Voices', date: '2099-03-24',
    time: '19:00', location: 'Spring Hall', poster_url: poster,
    program, description: '', is_visible: true,
  }
  return renderToStaticMarkup(createElement(MemoryRouter, null,
    createElement(SampleLanguageContext.Provider, { value: locale },
      createElement(HomeV4PerformanceCarousel, {
        concerts: [concert], title: 'Events', description: '',
        detailButtonLabel: 'View event', concertButtonLabel: 'See all dates',
      }),
    ),
  ))
}

test('the three leaves present the CMS title, event information and full ordered programme in both languages', () => {
  const works = ['Opening', '작품'.repeat(100), 'Intermezzo', 'Opening', 'Finale']
  for (const language of ['ko', 'en']) {
    const html = render(language, works)
    const [, art, info, leaf, ...extra] = html.split('class="concert-folio__panel concert-folio__')
    assert.deepEqual(extra, [])
    assert.match(art, /^art"[\s\S]*hero-performance\.jpg[\s\S]*봄 연주회[\s\S]*Spring Voices/)
    assert.match(info, /^info"[\s\S]*dateTime="2099-03-24"[\s\S]*Spring Hall/i)
    assert.ok(info.includes(language === 'en' ? 'Performance' : '공연 안내'))
    assert.match(leaf, /^leaf"/)
    assert.ok(leaf.includes(language === 'en' ? 'Programme' : '연주 곡목'))
    const items = [...leaf.matchAll(/<li>(.*?)<\/li>/gs)].map(match => match[1].replace(/<span aria-hidden="true">.*?<\/span>|<[^>]*>/gs, ''))
    assert.deepEqual(items, works)
  }
})

test('pending programmes show a localized announcement, not an invented work or blank list', () => {
  for (const [locale, message] of [['ko', '곡목은 추후 안내합니다.'], ['en', 'Programme to be announced.']]) {
    const html = render(locale)
    assert.ok(html.includes(message))
    assert.doesNotMatch(html, /<ol>|<li>/)
  }
})

test('both controls refer to the same inert spread and leave quick links outside the fold', () => {
  const html = render('ko')
  const [lead, folio] = html.split('class="concert-folio"')
  assert.match(lead, /href="\/concerts\/spring"[^>]*>[\s\S]*View event/)
  assert.match(lead, /href="\/concerts"[^>]*>[\s\S]*See all dates/)
  assert.match(folio, /href="\/contact\?section=performance"/)
  const spread = folio.match(/<div class="concert-folio__spread"[^>]*>/)?.[0]
  assert.match(spread, /\binert\b/)
  assert.match(spread, /aria-hidden="true"/)
  const id = spread.match(/id="([^"]+)"/)?.[1]
  assert.ok(id)
  for (const name of ['cover', 'switch']) {
    const control = folio.match(new RegExp('<button[^>]*class="concert-folio__' + name + '"[^>]*>'))?.[0]
    assert.ok(control?.includes('aria-controls="' + id + '"'))
    assert.match(control, /aria-expanded="false"/)
    assert.doesNotMatch(control, /\binert\b/)
  }
  assert.match(folio, /aria-label="봄 연주회 · Spring Voices 브로슈어 펼치기"/)
  assert.match(render('en'), /aria-label="Open brochure for 봄 연주회 · Spring Voices"/)
})

test('opening excludes the cover, Escape closes and returns focus to the persistent toggle', () => {
  assert.match(component, /className="concert-folio__cover"[^>]*inert=\{open\}/)
  assert.match(component, /className="concert-folio__spread"[^>]*inert=\{!open\}[^>]*aria-hidden=\{!open\}/)
  assert.match(component, /if \(open && event\.key === 'Escape'\)\s*\{\s*setOpen\(false\)\s*toggle\.current\?\.focus\(\{ preventScroll: true \}\)/)
  assert.match(component, /ref=\{toggle\}\s*className="concert-folio__switch"[\s\S]*?aria-expanded=\{open\}[\s\S]*?setOpen\(!open\)/)
  assert.match(component, /'Close brochure' : '브로슈어 접기'/)
})

test('the cover describes the actual poster or the choir photo when there is no poster', () => {
  assert.match(render('ko'), /alt="봄 연주회 · Spring Voices 공연 포스터"/)
  assert.match(render('en'), /alt="Poster for 봄 연주회 · Spring Voices"/)
  assert.match(render('ko', [], null), /alt="서울모테트청소년합창단 연주 모습"/)
  assert.match(render('en', [], null), /alt="Seoul Motet Youth Choir in concert"/)
})
