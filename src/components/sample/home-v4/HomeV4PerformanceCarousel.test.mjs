import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

const vite = await createServer({
  configFile: false,
  appType: 'custom',
  cacheDir: 'node_modules/.vite-home-concert-records-test',
  logLevel: 'silent',
  server: { middlewareMode: true },
})
after(() => vite.close())
const { HomeV4PerformanceCarousel } = await vite.ssrLoadModule(
  '/src/components/sample/home-v4/HomeV4PerformanceCarousel.tsx',
)

function concert(id, overrides = {}) {
  return {
    id, title: `CMS 공연 ${id}`, category: 'regular', date: '2099-10-01',
    time: '19:00', location: 'CMS 공연장', poster_url: '', description: '',
    program: [], performers: [], ticket_url: '', apply_url: '',
    status: 'scheduled', is_visible: true,
    created_at: '2026-09-26T00:00:00Z', updated_at: '2026-09-26T00:00:00Z',
    ...overrides,
  }
}

function render(concerts) {
  return renderToStaticMarkup(createElement(MemoryRouter, null,
    createElement(HomeV4PerformanceCarousel, {
      concerts, title: 'CMS 공연 섹션', description: 'CMS 섹션 소개',
      detailButtonLabel: 'CMS 상세 보기', concertButtonLabel: 'CMS 전체 일정',
      emptyTitle: 'CMS 공개 공연 없음', emptyDescription: '공연을 등록하면 안내합니다.',
      emptyButtonLabel: '공연 목록 확인',
    }),
  ))
}

function choices(html) {
  return [...html.matchAll(/aria-label="\d+번 공연 ([^"]+) 보기"/g)]
    .map(match => match[1])
}

test('single performance has one brochure and no redundant carousel controls', () => {
  const html = render([concert('A')])
  assert.deepEqual(choices(html), [])
  assert.match(html, /CMS 공연 A/)
  assert.equal((html.match(/class="concert-folio__spread"/g) ?? []).length, 1)
  assert.doesNotMatch(html, /이전 공연 브로슈어|다음 공연 브로슈어|1\s*\/\s*1/)
})

test('two CMS concerts render exactly two choices and one active, accessible brochure', () => {
  const html = render([concert('A'), concert('B')])
  assert.deepEqual(choices(html), ['CMS 공연 A', 'CMS 공연 B'])
  assert.equal((html.match(/aria-pressed="true"/g) ?? []).length, 1)
  assert.match(html, /이전 공연 브로슈어/)
  assert.match(html, /다음 공연 브로슈어/)
  assert.match(html, /href="\/concerts\/A"/)
  assert.doesNotMatch(html, /href="\/concerts\/B"/)
})

test('long subtitle and all announced works remain intact in a collapsed, inert spread', () => {
  const program = ['첫 곡', 'Second', '긴 제목'.repeat(24), 'Fourth', 'Finale']
  const html = render([concert('A', {
    title: '제12회 정기연주회 · A HOLY, SILENT NIGHT', program, poster_url: 'https://example.org/poster.webp',
  })])
  assert.match(html, /제12회 정기연주회<span>A HOLY, SILENT NIGHT<\/span>/)
  assert.match(html, /class="concert-folio__spread"[^>]+inert="" aria-hidden="true"/)
  assert.match(html, /aria-expanded="false"/)
  assert.match(html, /src="https:\/\/example.org\/poster.webp"/)
  for (const work of program) assert.ok(html.includes(work))
  assert.doesNotMatch(html, /…/)
})

test('invalid remote poster falls back to the local archive', () => {
  const html = render([concert('A', { poster_url: 'javascript:alert(1)' })])
  assert.doesNotMatch(html, /javascript:/)
  assert.match(html, /hero-performance\.jpg/)
})

test('no CMS concert renders the editable empty state and no event controls or detail links', () => {
  const html = render([])
  for (const text of ['CMS 공연 섹션', 'CMS 공개 공연 없음', '공연을 등록하면 안내합니다.', '공연 목록 확인']) {
    assert.ok(html.includes(text), `missing empty-state copy: ${text}`)
  }
  assert.deepEqual(choices(html), [])
  assert.doesNotMatch(html, /concert-folio__cover|이전 공연 브로슈어|다음 공연 브로슈어|href="[^"]*concerts\//)
})

test('hidden records do not render and the existing three-concert limit uses only CMS records', () => {
  const html = render([
    concert('hidden', { is_visible: false }),
    concert('A'), concert('B'), concert('C'), concert('D'),
  ])
  assert.deepEqual(choices(html), ['CMS 공연 A', 'CMS 공연 B', 'CMS 공연 C'])
  assert.doesNotMatch(html, /CMS 공연 hidden|CMS 공연 D/)
})

test('the home programme links to details but withholds unsafe, closed and future sales', () => {
  for (const metadata of [
    { ticket_url: 'https://example.org/book', ticket_opens_at: '2099-09-01T10:00:00+09:00' },
    { ticket_url: 'https://example.org/book', status: 'closed' },
    { ticket_url: 'javascript:alert(1)' },
    { ticket_url: '' },
  ]) {
    const html = render([concert('A', metadata)])
    assert.match(html, /href="\/concerts\/A"/)
    assert.doesNotMatch(html, /example.org|javascript:|예매하기/)
  }
})

test('the home programme shows time, location and a safe external booking action during sales', () => {
  const html = render([concert('B', {
    ticket_url: 'https://example.org/book',
    ticket_opens_at: '2020-09-01T10:00:00+09:00',
  })])
  assert.match(html, /href="https:\/\/example.org\/book"/)
  assert.match(html, /rel="noopener noreferrer"/)
  assert.match(html, /19:00/)
  assert.match(html, /CMS 공연장/)
})
