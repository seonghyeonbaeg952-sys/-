import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import ts from 'typescript'

// Compile the actual small model and its date dependency without a native Vite
// worker: Windows worker teardown intermittently exits with an access violation.
async function moduleUrl(path, imports = {}) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  let { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  for (const [specifier, url] of Object.entries(imports)) {
    outputText = outputText.replaceAll(`'${specifier}'`, `'${url}'`).replaceAll(`"${specifier}"`, `"${url}"`)
  }
  return `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`
}
const dateUrl = await moduleUrl('../../utils/formatDate.ts')
const model = await import(await moduleUrl('./noticeViewModel.ts', {
  '../../utils/formatDate': dateUrl,
  '../../utils/publicSearch': await moduleUrl('../../utils/publicSearch.ts'),
}))

const loadModel = () => model
const notice = (id, overrides = {}) => ({
  id, title: '공지 제목', content: '연습 장소 안내', category: 'notice',
  is_important: false, is_visible: true, cover_image_url: '',
  created_at: '2026-06-27T03:00:00Z', updated_at: '2026-06-27T03:00:00Z',
  ...overrides,
})

test('only visible notices are counted; the server priority order and input stay unchanged', async () => {
  const { filterNotices } = await loadModel()
  const rows = Object.freeze([
    notice('pinned', { is_important: true, created_at: '2025-01-01' }),
    notice('newest'), notice('hidden', { is_visible: false, is_important: true }),
  ])
  assert.deepEqual(filterNotices(rows, { query: '', category: 'all', importantOnly: false }).map(n => n.id), ['pinned', 'newest'])
  assert.deepEqual(rows.map(n => n.id), ['pinned', 'newest', 'hidden'])
})

test('search matches CMS title and body, ignoring case and surrounding whitespace', async () => {
  const { filterNotices } = await loadModel()
  const rows = [notice('title', { title: 'CHOIR 안내' }), notice('body', { content: 'Choir rehearsal' }), notice('other')]
  assert.deepEqual(filterNotices(rows, { query: '  choir  ', category: 'all', importantOnly: false }).map(n => n.id), ['title', 'body'])
  assert.equal(filterNotices(rows, { query: '   ', category: 'all', importantOnly: false }).length, 3)
})

test('importance, category and search are intersected; an unmatched filter returns no fabricated rows', async () => {
  const { filterNotices } = await loadModel()
  const rows = [notice('match', { category: 'join', is_important: true }), notice('ordinary', { category: 'join' }), notice('different-category', { is_important: true })]
  assert.deepEqual(filterNotices(rows, { query: '장소', category: 'join', importantOnly: true }).map(n => n.id), ['match'])
  assert.deepEqual(filterNotices(rows, { query: '없음', category: 'join', importantOnly: true }), [])
  assert.deepEqual(filterNotices([], { query: '', category: 'all', importantOnly: false }), [])
})

test('category and pinned counts predict a single filter change and never disclose hidden entries', () => {
  const rows = Object.freeze([
    notice('recruit', { category: 'join', is_important: true }),
    notice('recruit2', { category: 'join' }),
    notice('show', { category: 'concert', is_important: true }),
    notice('news', { category: 'news', content: '연주 사진' }),
    notice('private', { category: 'press', is_important: true, is_visible: false }),
  ])
  for (const category of ['all', 'join', 'news', 'press']) {
    for (const importantOnly of [true, false]) {
      const filters = { query: '연습장소', category, importantOnly, sort: 'newest' }
      const { results, categories, counts, importantCount } = model.noticeBrowseResults(rows, filters)
      assert.deepEqual(results, model.filterNotices(rows, filters))
      assert.deepEqual([...categories], ['join', 'concert', 'news'])
      for (const key of ['all', ...categories]) {
        assert.equal(counts.get(key) ?? 0, model.filterNotices(rows, { ...filters, category: key }).length)
      }
      assert.equal(importantCount, model.filterNotices(rows, { ...filters, importantOnly: true }).length)
    }
  }
})

test('CMS category labels work in list and detail, with safe unknown-category fallback', async () => {
  const { getNoticeCategoryLabel, isNoticeCategory } = await loadModel()
  for (const [value, label] of [['notice', '공지'], ['join', '모집'], ['concert', '공연'], ['rehearsal', '연습'], ['press', '보도자료'], ['news', '소식']]) {
    assert.equal(getNoticeCategoryLabel(value), label)
    assert.equal(isNoticeCategory(value), true)
  }
  assert.equal(getNoticeCategoryLabel('future-category'), 'future-category')
  assert.equal(getNoticeCategoryLabel(''), '공지')
  assert.equal(isNoticeCategory('constructor'), false)
  assert.equal(isNoticeCategory(null), false)
})

test('excerpt normalizes whitespace, preserves plain text, and limits only the list preview', async () => {
  const { getNoticeExcerpt } = await loadModel()
  assert.equal(getNoticeExcerpt('  첫 줄\n\n둘째   줄  '), '첫 줄 둘째 줄')
  assert.equal(getNoticeExcerpt(''), '')
  assert.equal(getNoticeExcerpt('<script>text</script>'), '<script>text</script>')
  assert.equal(getNoticeExcerpt('가'.repeat(111)), `${'가'.repeat(110)}…`)
})

test('date presentation is compact without changing the source timestamp', async () => {
  const { formatNoticeDate } = await loadModel()
  assert.equal(formatNoticeDate('2026-06-27T03:00:00Z'), '2026.06.27')
  assert.equal(formatNoticeDate(''), '')
  assert.equal(formatNoticeDate('not-a-date'), 'not-a-date')
})

test('notice searches tolerate spaces in Korean titles and line breaks in text', () => {
  const items = [notice('n', { title: '홈페이지 안내', content: '합창단\n입단지원서' })]
  for (const query of ['홈페이지안내', '합창단 입단 지원서']) {
    assert.deepEqual(model.filterNotices(items, { query, category: 'all', importantOnly: false }), items)
  }
})

test('the excerpt includes a late hit and keeps original spacing and full-width digits', () => {
  const text = '앞'.repeat(200) + '제１２회\n 정기연주회' + '뒤'.repeat(140)
  const hit = model.getNoticePreview(text, '제12회정기연주회', true)
  assert.equal(hit.match, '제１２회 정기연주회')
  assert.equal(hit.before, '…' + '앞'.repeat(38))
  assert.ok(hit.after.endsWith('…'))
  assert.equal((hit.before + hit.match + hit.after).length, 112)
})

test('notice previews preserve untrusted text as text and handle a nonmatching title', () => {
  const text = '봄 <b>Festival</b> 2026'
  assert.deepEqual(model.getNoticePreview(text, 'FESTIVAL'), { before: '봄 <b>', match: 'Festival', after: '</b> 2026' })
  assert.deepEqual(model.getNoticePreview(text, '겨울'), { before: text, match: '', after: '' })
  assert.equal(model.getNoticePreview(text, ' ').before, text)
  assert.equal(model.getNoticePreview('가'.repeat(150) + '안내', '안내', true).before.length, 109)
})

test('manual summaries are searchable but never mask a matching passage in the article', () => {
  const story = notice('story', { summary: '   모집 요약  ', content: '자세한 입단 안내' })
  assert.deepEqual(model.filterNotices([story], { query: '모집요약', category: 'all', importantOnly: false }), [story])
  assert.equal(model.noticePreviewText(story, ''), '모집 요약')
  assert.equal(model.noticePreviewText(story, '모집요약'), '모집 요약')
  assert.equal(model.noticePreviewText(story, '입단안내'), '자세한 입단 안내')
  assert.equal(model.noticePreviewText({ ...story, summary: ' ' }, ''), story.content)
  assert.equal(model.getNoticeExcerpt('가'.repeat(109) + '🎵끝'), '가'.repeat(109) + '🎵…')
  assert.equal(model.getNoticeExcerpt('a'.repeat(105) + ' enquiries'), 'a'.repeat(105) + '…')
})

test('latest ordering handles offsets, invalid dates and ties without mutating the pinned CMS order', () => {
  const rows = Object.freeze([
    notice('pinned', { is_important: true, created_at: '2024-01-01' }),
    notice('missing', { created_at: '' }),
    notice('older', { created_at: '2026-07-01T01:00:00+09:00' }),
    notice('new', { created_at: '2026-06-30T21:00:00Z' }),
    notice('tie', { created_at: '2026-06-30T21:00:00Z' }),
    notice('hidden', { is_visible: false, created_at: '2029-01-01' }),
  ])
  const filters = { query: '', category: 'all', importantOnly: false }
  assert.deepEqual(model.filterNotices(rows, { ...filters, sort: 'newest' }).map(n => n.id), ['new', 'tie', 'older', 'pinned', 'missing'])
  assert.equal(model.filterNotices(rows, { ...filters, sort: 'important' })[0].id, 'pinned')
  assert.equal(rows[0].id, 'pinned')
})

test('resource metadata counts each published link once and excludes article images', () => {
  const url = 'https://example.org/notice'
  const article = { blocks: [{ type: 'link', url }, { type: 'link', url: url + '/2' }, { type: 'image', url: url + '/photo' }] }
  assert.equal(model.noticeLinkCount(notice('text')), 0)
  assert.equal(model.noticeLinkCount(notice('links', { article, external_url: url })), 2)
})

test('one public notice needs no duplicate category or priority choices, while deep links stay reversible', () => {
  const rows = [notice('first', { category: 'notice', is_important: true }),
    notice('hidden', { category: 'join', is_visible: false, is_important: false })]
  const filters = { query: '', category: 'all', importantOnly: false, sort: 'important' }
  const single = model.noticeBrowseResults(rows, filters)
  assert.equal(single.showCategories, false)
  assert.equal(single.showPriority, false)
  const linked = model.noticeBrowseResults(rows, { ...filters, category: 'join', importantOnly: true })
  assert.equal(linked.showCategories, true)
  assert.equal(linked.showPriority, true)
  const mixed = model.noticeBrowseResults([...rows, notice('other', { category: 'join', is_important: false })],
    { ...filters, query: '없는 검색어' })
  assert.equal(mixed.showCategories, true)
  assert.equal(mixed.showPriority, true)
})
