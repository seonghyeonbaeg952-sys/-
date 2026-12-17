import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { after, test } from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

const vite = await createServer({ configFile: false, appType: 'custom', cacheDir: 'node_modules/.vite-site-copy-about-test', logLevel: 'silent', server: { middlewareMode: true } })
after(() => vite.close())
const { SiteEditorContext } = await vite.ssrLoadModule('/src/components/site-editor/useSiteEditor.ts')
const components = {}
for (const [page, folder, name] of [
  ['about', 'about', 'AboutOverviewExperience'], ['conductor', 'about', 'ConductorProfileDocument'],
  ['accompanist', 'about', 'AccompanistProfiles'], ['members', 'about', 'MembersArchiveExperience'],
  ['history', 'about', 'HistoryCueSheetExperience'], ['spirit', 'spirit', 'SpiritHeritageExperience'],
]) components[page] = (await vite.ssrLoadModule(`/src/components/${folder}/${name}.tsx`))[name]
const definitions = (await vite.ssrLoadModule('/src/content/siteCopyCatalog.ts')).siteCopyDefinitions
const historyRow = { id: 'fixture-history', year: '2020', title: 'CMS 기록 제목', content: 'CMS 기록 본문', is_visible: true, display_order: 1 }
const props = {
  about: {}, conductor: { person: null }, accompanist: { people: [] }, members: { members: [] },
  history: { history: [historyRow], defaultOpenIds: ['fixture-history'], shouldUseLegacyFallback: false },
  spirit: { hero: { title: 'CMS 표제', body: 'CMS 첫 화면 본문' }, motetMeaning: { title: 'CMS 모테트 표제', body: 'CMS 모테트 본문', quote: 'CMS 인용 원문' },
    manifestoText: 'CMS 문단1\n\nCMS 문단2\n\nCMS 문단3\n\nCMS 문단4', values: [{ number: '01', title: 'CMS 가치', summary: 'CMS 요약', description: 'CMS 설명' }],
    cta: { title: 'CMS 참여 표제', body: 'CMS 참여 본문', ctaLabel: 'CMS 입단', ctaUrl: '/join', secondaryCtaLabel: 'CMS 후원', secondaryCtaUrl: '/contact?section=support' } },
}
// Reviewed default markup; approved identity/photo/section changes are explicit below.
const approvedMarkupHashes = {
  // 2026-12-17: immediately visible intro and a joined Korean verb.
  about: '63b35d50d5fac1e03b8ccb7042bd75363f99a43d3b328501876778e7203c2170',
  // 2026-10-27: requested Dr. name, artistic role and source-specific choir crop.
  conductor: '25d5d341506ff407bf052ebfac264811025e4741f04403480971cdcf8a429725',
  // Current members retain grouped names without the four retired SATB buttons.
  accompanist: '1b4451b43221301500ed45ce3737a0da4af8166e58063ed01311ab948b0ff46b', members: '604ef4ac15cd60216a1262567b7a310b347848c63a08e1f2e3a9ab8226aed149',
  // 2026-10-27: only hero, lineage, community and closing remain, with the
  // approved tour images. Native NOW/NEXT anchors and MOTET rail are retained.
  // The five community voice cards were explicitly removed by the owner.
  history: '49dd95e8e8601b19c93aa4cea85853572b74afff47b6e39cc945800988ac9e49',
  // 2026-12-17: image labels follow their photos, the closing has no corner frame.
  spirit: 'fe1328df2412be4d8e8bfc619bc00eb021aa953be10b5b3cb07c8805c9fbc81e',
}
function render(page, { copy = (_page, _key, fallback) => fallback, values = props[page], device = 'desktop', preview = false, documents = {} } = {}) {
  const canvas = preview ? { subscribe: () => () => {}, getActiveId: () => null, register: () => () => {} } : undefined
  return renderToStaticMarkup(React.createElement(MemoryRouter, null,
    React.createElement(SiteEditorContext, { value: { copy, documents, device, isPreview: preview, canvas } }, React.createElement(components[page], values))))
}

test('retained Spirit lineage and community content register editable preview targets', () => {
  const html = render('spirit', { preview: true })
  const keys = [
    ...Array.from({ length: 4 }, (_, i) => [`spirit.lineage.${i}.title`, `spirit.lineage.${i}.body`]).flat(),
    'spirit.community.lead', 'spirit.community.centerLabel', 'spirit.community.closing',
  ]
  for (const key of keys) assert.ok(html.includes(`data-canvas-copy-key="${key}"`), `missing canvas source: ${key}`)
})

test('Spirit retains exactly the requested opening, lineage, community and closing sections', () => {
  const html = render('spirit')
  const ids = [...html.matchAll(/<section[^>]*\bid="([^"]+)"/g)].map(match => match[1])
  assert.deepEqual(ids, ['spirit-overview', 'spirit-lineage', 'spirit-community', 'spirit-join'])
  assert.doesNotMatch(html, /id="spirit-(?:motet|manifesto|faith|values|education)"/)
})

test('closing heading edits replace the complete visible sentence without a stale accessible label', () => {
  for (const device of ['mobile', 'tablet', 'desktop']) {
    const html = render('spirit', { device, preview: true,
      copy: (_page, key, fallback) => key === 'spirit.content.cta.title' ? 'CMS에서 바꾼 제목\n함께하세요.' : fallback,
    })
    const closing = html.slice(html.indexOf('id="spirit-join"'))
    assert.match(closing, /data-canvas-copy-key="spirit.content.cta.title"/)
    assert.match(closing, /CMS에서 바꾼 제목/)
    assert.doesNotMatch(closing, /spirit.closingCta.text[1-4]/)
    assert.doesNotMatch(closing.match(/<h2[^>]*>/)?.[0] ?? '', /aria-label/)
    assert.match(closing, /href="\/join"/)
    assert.match(closing, /href="\/contact\?section=support"/)
  }
})

test('Spirit community keeps its photograph and closing copy without the retired part-description cards', () => {
  const html = render('spirit', { preview: true })
  assert.match(html, /singing-together\.webp/)
  assert.match(html, /data-canvas-copy-key="spirit\.community\.closing"/)
  assert.doesNotMatch(html, /class="spirit-heritage__voices"|class="spirit-heritage__voice"|data-canvas-copy-key="spirit\.voices\./)
})

test('NOW/NEXT dots belong to their native year labels and register independently without duplicate text targets', () => {
  const html = render('spirit', { preview: true })
  for (const name of ['now', 'next']) {
    const id = `spirit.lineage.${name}`
    const escaped = id.replaceAll('.', '\\.')
    assert.equal([...html.matchAll(new RegExp(`data-site-layout="${escaped}"`, 'g'))].length, 1)
    assert.equal([...html.matchAll(new RegExp(`data-site-layout="${escaped}\\.dot"`, 'g'))].length, 1)
    const nativeYear = html.match(new RegExp(`<p[^>]*data-site-layout="${escaped}"[^>]*>([\\s\\S]*?)</p>`))?.[1]
    assert.ok(nativeYear, `${name} must own its native placement box`)
    assert.match(nativeYear, new RegExp(`<span[^>]*aria-hidden="true"[^>]*data-site-layout="${escaped}\\.dot"`))
    assert.doesNotMatch(nativeYear, new RegExp(`data-canvas-copy-key="${escaped}\\.dot"`))
    assert.match(nativeYear, new RegExp(`data-canvas-copy-key="${escaped}"`))
  }
})

test('NOW/NEXT enter from the side without translating or scaling the adjacent dot anchor', () => {
  const html = render('spirit', { preview: true })
  for (const name of ['now', 'next']) {
    const escaped = `spirit.lineage.${name}`.replaceAll('.', '\\.')
    const [, opening, content] = html.match(new RegExp(`(<p[^>]*data-site-layout="${escaped}"[^>]*>)([\\s\\S]*?)</p>`)) ?? []
    assert.ok(opening, `${name} must keep its native placement anchor`)
    assert.doesNotMatch(opening, /\btransform:/, `${name}'s dot must not inherit the label's entrance transform`)
    const label = content.match(/<span[^>]*class="spirit-heritage__milestone-label"[^>]*>([\s\S]*?)<\/span>/)?.[0]
    assert.ok(label, `${name} must animate its text separately from the dot`)
    assert.match(label, /transform:translateX\(-?[\d.]+px\) scale\([\d.]+\)/)
    assert.doesNotMatch(label, /spirit-heritage__milestone-dot|aria-hidden/)
    const dot = content.match(new RegExp(`<span[^>]*data-site-layout="${escaped}\\.dot"[^>]*>`))?.[0]
    assert.match(dot, /transform:scale\([\d.]+\)/)
    assert.doesNotMatch(dot, /translateX|translateY/)
  }
})

test('separate NOW/NEXT entrance layers retain both label and dot CMS offsets without altering source text', () => {
  const documents = { spirit: { schemaVersion: 1, copy: {}, deviceCopy: {}, appearance: {}, textLayouts: { desktop: {
    'spirit.lineage.now': { offsetX: 18, offsetY: -10 },
    'spirit.lineage.now.dot': { offsetX: 8, offsetY: 5 },
  } } } }
  const html = render('spirit', { documents, preview: true })
  const [, opening, content] = html.match(/(<p[^>]*data-site-layout="spirit\.lineage\.now"[^>]*>)([\s\S]*?)<\/p>/) ?? []
  assert.match(opening, /translate:18px -10px/)
  assert.doesNotMatch(opening, /\btransform:/)
  const dot = content.match(/<span[^>]*data-site-layout="spirit\.lineage\.now\.dot"[^>]*>/)?.[0]
  assert.match(dot, /translate:8px 5px/)
  assert.match(content, /data-canvas-copy-key="spirit\.lineage\.now"[^>]*>NOW</)
})

test('NOW/NEXT text approaches its left-hand marker from the clear side rather than crossing it', () => {
  const html = render('spirit', { preview: true })
  for (const name of ['now', 'next']) {
    const escaped = `spirit.lineage.${name}`.replaceAll('.', '\\.')
    const content = html.match(new RegExp(`<p[^>]*data-site-layout="${escaped}"[^>]*>([\\s\\S]*?)</p>`))?.[1]
    const label = content.match(/<span[^>]*class="spirit-heritage__milestone-label"[^>]*>/)?.[0]
    const offset = Number(label.match(/translateX\((-?[\d.]+)px\)/)?.[1])
    assert.ok(offset > 0, `${name} must start right of its final position to leave the left-hand dot clear`)
  }
})

test('repeated MOTET replaces the lineage line only on desktop, not mobile or tablet', () => {
  for (const device of ['mobile', 'tablet', 'desktop']) {
    const html = render('spirit', { device })
    const rail = html.match(/<svg[^>]*class="spirit-heritage__timeline-curve"[\s\S]*?<\/svg>/)?.[0]
    assert.ok(rail)
    if (device === 'desktop') {
      assert.match(rail, /spirit-heritage__lineage-motet/)
      const letters = [...rail.matchAll(/<text[^>]*>([MOET])<\/text>/g)].map(match => match[1]).join('')
      assert.match(letters, /^(?:MOTET){12,}$/)
    } else {
      assert.doesNotMatch(rail, /MOTET|spirit-heritage__lineage-motet/)
      assert.match(rail, /stroke="var\(--spirit-orange\)"/)
      assert.match(rail, /stroke-width="3"/)
    }
  }
})

for (const [page, text] of Object.entries({ about: '청소년의 목소리로', conductor: '지휘자 소개', accompanist: '반주자 소개', members: '함께한 모든 이름이', history: '한 줄의 기록이', spirit: '정신은 선언이 아니라' })) {
  test(`${page} title reads its own page key even when rendered outside that route`, () => {
    const calls = []
    const html = render(page, { copy(target, key, fallback) { calls.push({ target, key, fallback }); return fallback === text ? 'OVERRIDE-SENTINEL' : fallback } })
    assert.ok(html.includes('OVERRIDE-SENTINEL'))
    const call = calls.find(item => item.fallback === text)
    assert.equal(call.target, page)
    assert.ok(call.key.startsWith(`${page}.`))
  })
  test(`${page} without overrides preserves every original rendered character, tag and line break`, () => {
    const html = render(page)
    // Device metadata scopes CSS without changing any source word or tag.
    const unchangedMarkup = page === 'spirit' ? html.replace(' data-spirit-device="desktop"', '') : html
    assert.equal(createHash('sha256').update(unchangedMarkup).digest('hex'), approvedMarkupHashes[page])
  })
}

test('the origin year names the founding choir and keeps the two-line caption', () => {
  const html = render('spirit')
  assert.match(html, /1989\s*<small>서울모테트합창단<\/small>/)
  assert.match(html, /하나의 정신에서 시작된 울림,<br\s*\/?>(수많은 목소리로 이어지는 역사\.)/)
})

test('Spirit composition and copy share the selected CMS device instead of separate CSS breakpoints', () => {
  for (const device of ['mobile', 'tablet', 'desktop']) {
    const html = render('spirit', { device })
    assert.match(html, new RegExp(`<div class="spirit-heritage" data-spirit-device="${device}">`))
    assert.equal((html.match(/data-spirit-device=/g) ?? []).length, 1)
    assert.ok(html.includes('CMS 첫 화면 본문'))
    assert.match(html, /href="\/join"/)
  }
})

test('catalog entries are unique and every observed consumer carries the original catalog fallback', () => {
  assert.ok(definitions.length > 80, 'the fixed-copy catalog must cover the six assigned components')
  const lookup = new Map(definitions.map(field => [field.key, field]))
  assert.equal(lookup.size, definitions.length)
  const seen = new Set()
  const copy = (page, key, fallback) => {
    const field = lookup.get(key)
    assert.ok(field, `missing catalog entry: ${key}`)
    assert.equal(field.page, page)
    if (!key.includes('.content.')) assert.equal(field.defaultValue, fallback)
    seen.add(key)
    return fallback
  }
  for (const page of Object.keys(components)) render(page, { copy })
  render('history', { copy, values: { history: [], shouldUseLegacyFallback: false } })
  render('history', { copy, values: { ...props.history, compact: true, history: [{ ...historyRow, content: '' }] } })
  render('accompanist', { copy, values: { people: [{ id: 'person', name: 'CMS 이름', description: 'CMS 반주자 원문', education_items: 'CMS 학력', current_roles: 'CMS 활동', message: 'CMS 인사 원문' }] } })
  assert.ok(seen.size > 80)
})

test('copy overrides never replace domain CMS originals, private member names or navigation destinations', () => {
  const changed = (_page, _key, fallback) => `EDITED:${fallback}`
  const conductor = render('conductor', { copy: changed, values: { person: { name: 'CMS 지휘자', profile_summary: 'CMS 프로필 원문', current_roles: 'CMS 현직', photo_url: '/images/profile-fixture.jpg' } } })
  assert.ok(conductor.includes('CMS 프로필 원문')); assert.ok(conductor.includes('CMS 현직')); assert.ok(!conductor.includes('EDITED:CMS'))
  const history = render('history', { copy: changed })
  assert.ok(history.includes('CMS 기록 본문')); assert.ok(!history.includes('EDITED:CMS 기록'))
  const spirit = render('spirit', { copy: changed })
  for (const text of ['CMS 첫 화면 본문', 'CMS 참여 본문']) assert.ok(spirit.includes(text))
  assert.ok(spirit.includes('EDITED:CMS 첫 화면 본문'), 'Explicit editorial fields now support draft overrides while their CMS source remains the fallback')
  assert.match(spirit, /href="\/join"/)
  assert.match(spirit, /href="\/contact\?section=support"/)
})

test('static array labels and disclosure actions are editable without changing their functional values', () => {
  for (const [page, original] of [['about', '음악적 역량과 예술성'], ['about', '정기연주회'], ['members', '현단원'], ['history', '모두 접기'], ['spirit', '서울모테트합창단의 시작']]) {
    const html = render(page, { copy: (_page, _key, fallback) => fallback === original ? 'ARRAY-OVERRIDE' : fallback })
    assert.ok(html.includes('ARRAY-OVERRIDE'), `${page}: ${original}`)
  }
  const members = render('members', { copy: (_page, _key, fallback) => fallback === '현단원' ? 'CURRENT-OVERRIDE' : fallback })
  assert.match(members, /aria-pressed="true"[^>]*>CURRENT-OVERRIDE<\/button>/)
})

test('member classification headings can change while the safe display name and grouping remain intact', () => {
  const html = render('members', { values: { members: [{ id: 'safe-fixture', display_name: '이○', part: 'soprano', group_type: 'middle', member_status: 'active', display_order: 0, name: 'PRIVATE FULL NAME' }] },
    copy: (_page, key, fallback) => key === 'members.groupHeading.soprano' ? 'GROUP-OVERRIDE' : fallback })
  assert.ok(html.includes('GROUP-OVERRIDE'))
  assert.ok(html.includes('이○'))
  assert.match(html, /id="member-group-soprano"/)
  assert.ok(!html.includes('PRIVATE FULL NAME'))
})

test('English roles, decorative labels and accessible names are editable in their original language', () => {
  for (const [page, original, values] of [
    ['about', 'VOICES'], ['conductor', 'CURRENT'],
    ['accompanist', 'Piano Accompanist', { people: [{ id: 'fixture', name: 'CMS 반주자' }] }],
    ['members', 'All voices.'], ['members', 'All voices. One archive.'],
    ['history', 'PERFORMANCE INDEX'], ['spirit', 'SPIRIT'],
  ]) {
    const html = render(page, { values: values ?? props[page], copy: (_page, _key, fallback) => fallback === original ? 'ENGLISH-EDIT' : fallback })
    assert.ok(html.includes('ENGLISH-EDIT'), `${page}: ${original}`)
  }
})

test('English array captions and profile labels are editable while functional grouping and domain data remain intact', () => {
  for (const [page, original] of [['about', 'MUSICAL ARTISTRY'], ['about', 'BREATHE'], ['about', 'FOUNDED IN SEOUL'], ['spirit', 'NOW']]) {
    assert.ok(render(page, { copy: (_page, _key, fallback) => fallback === original ? 'CAPTION-EDIT' : fallback }).includes('CAPTION-EDIT'), original)
  }
  const members = render('members', { values: { members: [{ id: 'fixture', display_name: '김○', part: 'soprano', group_type: 'middle', member_status: 'active', display_order: 0 }] },
    copy: (_page, _key, fallback) => fallback === 'SOPRANO' ? 'GROUP-CAPTION' : fallback })
  assert.ok(members.includes('GROUP-CAPTION')); assert.match(members, /id="member-group-soprano"/)
  const conductor = render('conductor', { copy: (_page, _key, fallback) => `EDIT:${fallback}` })
  assert.ok(conductor.includes('2014 — PRESENT')); assert.ok(conductor.includes('Dr. Hyung-Su Kim'))
  assert.ok(conductor.includes('EDIT:Dr. Hyung-Su Kim'), 'The approved English profile label keeps its explicit editor key')
})

test('explicit spirit content keys edit CMS-provided paragraphs without changing unrelated values or destinations', () => {
  const replacements = { 'spirit.content.hero.body': '교육 소개 교체',
    'spirit.content.cta.body': '참여 설명 교체', 'spirit.content.cta.supportLabel': '후원 안내' }
  const html = render('spirit', { copy: (_page, key, fallback) => replacements[key] ?? fallback })
  for (const text of Object.values(replacements)) assert.ok(html.includes(text), `not rendered: ${text}`)
  assert.ok(!html.includes('CMS 문단2'), 'The retired manifesto no longer renders')
  assert.ok(!html.includes('CMS 요약'), 'The retired values section no longer renders')
  assert.match(html, /href="\/join"/)
  assert.match(html, /href="\/contact\?section=support"/)
})
