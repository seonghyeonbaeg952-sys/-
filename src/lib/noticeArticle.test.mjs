import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { compileFunction } from 'node:vm'
import * as jsx from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'

// Supply only the named dependencies. No real auth, network or object URLs in these tests.
async function compile(path) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  })
  const run = compileFunction(outputText, ['exports', 'require', 'URL'], { filename: path })
  return (imports = {}, urls = URL) => {
    const exports = {}
    run(exports, name => imports[name] ?? assert.fail('Unexpected import: ' + name), urls)
    return exports
  }
}

const resources = (await compile('./noticeResources.ts'))()
const model = (await compile('./noticeArticle.ts'))({ './noticeResources': resources })
const { NoticeText } = (await compile('../components/notices/NoticeText.tsx'))({
  'react/jsx-runtime': jsx, react: jsx, '../../lib/noticeArticle': model,
})
const renderText = block => renderToStaticMarkup(jsx.jsx(NoticeText, { block }))
const { validateImageFile } = (await compile('./storage.ts'))({ './auth': {} })
const loadDraft = await compile('../components/admin/noticeArticleDraft.ts')
const { editNoticeArticle, encodeNoticeArticle, publicNoticeArticle, validateNoticeArticle } = model
const article = (blocks, overrides = {}) => ({ summary: '', importantUntil: '', blocks, ...overrides })
const photo = (url, alt = '합창단 무대') => ({ type: 'image', url, alt, caption: '' })
const link = (url, text = '예매 안내') => ({ type: 'link', url, text })
const png = name => new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], name, { type: 'image/png' })

function fixture(responses = []) {
  const writes = [], staged = [], revoked = []
  const draft = loadDraft({
    '../../lib/noticeArticle': model,
    '../../lib/noticeResources': resources,
    '../../lib/storage': {
      validateImageFile,
      async uploadImage({ file, folder }) {
        assert.equal(folder, 'notices')
        writes.push(file.name)
        const result = responses.shift()
        if (result instanceof Error) throw result
        return result ?? { data: { publicUrl: 'https://example.org/' + file.name }, error: null }
      },
    },
  }, {
    createObjectURL(file) { return 'blob:photo-' + staged.push(file) },
    revokeObjectURL(url) { revoked.push(url) },
  })
  return { ...draft, photos: new draft.NoticePhotoDrafts(), writes, staged, revoked }
}

test('legacy paragraphs stay plain and text resembling the article marker survives a save', () => {
  const legacy = '첫 줄\n\n두 번째 줄 <b>안내</b>'
  assert.equal(encodeNoticeArticle(editNoticeArticle(legacy)), legacy)
  assert.equal(publicNoticeArticle(legacy), undefined)
  for (const text of ['SMYC_NOTICE_V1:{', 'SMYC_NOTICE_V1:{"blocks":[]}', '  SMYC_NOTICE_V1:미완성']) {
    assert.equal(publicNoticeArticle(text), undefined)
    const content = editNoticeArticle(text)
    assert.equal(content.blocks[0].text, text)
    assert.deepEqual(editNoticeArticle(encodeNoticeArticle(content)), content)
  }
})

test('document text keeps combined formatting, line spacing and alignment through editing and publishing', () => {
  const run = { text: '오디션', bold: true, italic: true, underline: true, strike: true,
    highlight: true, color: '#184c89', size: 24 }
  const rich = { type: 'paragraph', text: run.text, align: 'center', runs: [run] }
  const blank = { type: 'paragraph', text: '', runs: [] }
  const aligned = { type: 'paragraph', text: '안내', align: 'right' }
  for (const blocks of [[rich], [aligned], [rich, blank, aligned]]) {
    const original = article(blocks)
    const raw = encodeNoticeArticle(original)
    assert.deepEqual(editNoticeArticle(raw), original)
    assert.deepEqual(publicNoticeArticle(raw), original)
    assert.equal(validateNoticeArticle(original), undefined)
  }
  const markup = renderText(rich)
  for (const item of ['data-align="center"', 'color:#184c89', 'font-size:24px', '<u>', '<s>', '<em>', '<mark>', '<strong>']) {
    assert.ok(markup.includes(item), item)
  }
  assert.match(renderText(blank), /<br\s*\/>/)
  assert.equal(model.noticeArticleText(article([rich, blank, aligned])), '오디션\n\n안내')
})

test('explicit literal text is never parsed as old markers or injected as HTML', () => {
  const legacy = { type: 'heading', text: '**입단** ==안내==' }
  const literal = { type: 'paragraph', text: legacy.text, runs: [{ text: legacy.text }] }
  const original = article([legacy, literal])
  const published = publicNoticeArticle(encodeNoticeArticle(original))
  assert.deepEqual(model.noticeBlockRuns(legacy), [
    { text: '입단', bold: true }, { text: ' ' }, { text: '안내', highlight: true },
  ])
  assert.equal(model.noticeArticleText(published), '입단 안내\n\n**입단** ==안내==')
  assert.equal(renderText(legacy), '<h2><strong>입단</strong> <mark>안내</mark></h2>')
  assert.match(renderText(literal), />\*\*입단\*\* ==안내==<\/p>/)
  const text = '<img src=x onerror=alert(1)>'
  assert.match(renderText({ type: 'paragraph', text, runs: [{ text, bold: true }] }), /&lt;img .*&gt;/)
})

test('malformed runs fall back to the authoritative text and custom styles are discarded', () => {
  const text = '합창단'
  const plain = { type: 'paragraph', text, runs: [{ text }] }
  for (const runs of [null, {}, [null], [{ text: 42 }], [{ text: '다른 내용' }], [],
    [{ text, size: 200, color: 'url(https://example.org)', bold: 'false', className: 'hidden', style: { display: 'none' } }],
  ]) {
    const raw = encodeNoticeArticle(article([{ ...plain, align: 'fixed', runs }]))
    assert.deepEqual(editNoticeArticle(raw).blocks, [plain])
    assert.deepEqual(publicNoticeArticle(raw).blocks, [plain])
  }
})

test('one styled selection can span multiple list items without losing text or adding empty entries', () => {
  const runs = [{ text: '  목요일 ' }, { text: '연습\r\n\n  금요일', bold: true }, { text: ' 공연  ' }]
  const block = { type: 'numbered', text: runs.map(run => run.text).join(''), runs }
  assert.match(renderText(block), /<li>목요일 <strong>연습<\/strong><\/li><li><strong>금요일<\/strong> 공연<\/li>/)
  assert.equal(renderText({ type: 'bullet', text: '  **안내**\n\n시간 ' }),
    '<ul><li><strong>안내</strong></li><li>시간</li></ul>')
})

test('all block types and template outlines survive editing without sharing mutable blocks', () => {
  const { templates, templateBlocks, blockLabels, emptyBlock } = fixture()
  const blocks = Object.keys(blockLabels).map(emptyBlock)
  const original = article(blocks, { summary: '한 줄 안내', importantUntil: '2028-02-29' })
  assert.deepEqual(editNoticeArticle(encodeNoticeArticle(original)), original)
  templates.forEach(({ sections }, index) => {
    const outline = templateBlocks(index)
    assert.deepEqual(outline.filter(block => block.type === 'heading').map(block => block.text), sections)
    outline[0].text = '수정한 제목'
    assert.equal(templateBlocks(index)[0].text, sections[0])
  })
})

test('unknown, malformed or oversized envelopes never become public article blocks', () => {
  for (const blocks of [
    [null], [{ type: 'html', text: 'not a block' }], [{ type: 'image', url: 'https://example.org' }],
    [{ type: 'link', url: 42, text: '안내' }], Array(model.noticeBlockLimit + 1).fill({ type: 'divider' }),
  ]) {
    const raw = 'SMYC_NOTICE_V1:' + JSON.stringify(article(blocks))
    assert.equal(publicNoticeArticle(raw), undefined)
    assert.equal(editNoticeArticle(raw).blocks[0].text, raw)
  }
  const allowed = Array(model.noticeBlockLimit).fill({ type: 'divider' })
  assert.equal(publicNoticeArticle(encodeNoticeArticle(article(allowed))).blocks.length, allowed.length)
})

test('public presentation strips unsafe URLs and blanks while searchable text retains captions and labels', () => {
  const formatted = '오늘 **공연**은 ==무료==입니다.'
  const paragraph = { type: 'paragraph', text: formatted }
  assert.deepEqual(model.noticeTextRuns(formatted), [
    { mark: '', text: '오늘 ' }, { mark: '**', text: '공연' }, { mark: '', text: '은 ' },
    { mark: '==', text: '무료' }, { mark: '', text: '입니다.' },
  ])
  assert.deepEqual(publicNoticeArticle(encodeNoticeArticle(article([paragraph]))).blocks, [paragraph])
  const value = encodeNoticeArticle(article([
    paragraph, { type: 'heading', text: '  ' }, { type: 'divider' },
    photo('blob:unavailable'), link('javascript:void(0)'), link('https://user:pass@example.org/'),
    photo('https://example.org/one'), { ...photo('https://example.org/two'), caption: '피날레' },
    link(' https://example.org '),
  ], { summary: '  공연 요약  ' }))
  const result = publicNoticeArticle(value)
  assert.equal(result.summary, '공연 요약')
  assert.deepEqual(result.blocks.map(block => block.type), ['paragraph', 'divider', 'image', 'image', 'link'])
  assert.equal(result.blocks.at(-1).url, 'https://example.org/')
  assert.equal(model.noticeArticleText(result), '오늘 공연은 무료입니다.\n\n합창단 무대\n\n피날레\n\n예매 안내')
})

test('validation checks real calendar dates and identifies the exact incomplete block', () => {
  assert.equal(validateNoticeArticle(article([], { importantUntil: '2028-02-29' })), undefined)
  for (const importantUntil of ['2027-02-29', '2028-02-30', '2028-13-01', '2028-3-1']) {
    assert.match(validateNoticeArticle(article([], { importantUntil })), /종료일/)
  }
  for (const [block, expected] of [
    [photo('https://example.org/a.png', ' '), /2번째.*대체 텍스트/],
    [link('https://example.org', ' '), /2번째.*문구/],
    [link('data:text/html,test'), /2번째.*주소/],
  ]) assert.match(validateNoticeArticle(article([{ type: 'divider' }, block])), expected)
})

test('invalid files allocate no previews and invalid blocks prevent every upload', async () => {
  const { photos, staged, writes } = fixture()
  assert.throws(() => photos.add(png('wrong.jpg')), /형식/)
  assert.throws(() => photos.add(new File([], 'empty.png', { type: 'image/png' })), /빈 이미지/)
  assert.throws(() => photos.add({ name: 'large.png', type: 'image/png', size: 5 * 1024 * 1024 + 1 }), /5MB/)
  assert.equal(staged.length, 0)
  const url = photos.add(png('입단 안내 (1).png'))
  const raw = encodeNoticeArticle(article([photo(url), link('/relative')]))
  assert.match(photos.validate(raw), /2번째/)
  await assert.rejects(photos.prepare(raw, true), /2번째/)
  assert.deepEqual(writes, [])
})

test('duplicate or rearranged blocks share an upload, removed photos are skipped and unpinning drops the date', async () => {
  const { photos, writes } = fixture()
  const a = photos.add(png('one.png'))
  photos.add(png('removed.png'))
  const b = photos.add(png('two.png'))
  const raw = encodeNoticeArticle(article([photo(b), photo(a), photo(b, '두 번째 설명')], { importantUntil: '2030-12-30' }))
  assert.equal(photos.validate(raw), undefined)
  assert.deepEqual(writes, [])
  const saved = editNoticeArticle(await photos.prepare(raw, true))
  assert.equal(saved.importantUntil, '2030-12-30')
  assert.deepEqual(saved.blocks.map(block => block.url), ['https://example.org/two.png', 'https://example.org/one.png', 'https://example.org/two.png'])
  assert.equal(saved.blocks[2].alt, '두 번째 설명')
  assert.equal(editNoticeArticle(await photos.prepare(raw, false)).importantUntil, '')
  assert.deepEqual(writes, ['two.png', 'one.png'])
})

test('retry after a partial failure keeps completed URLs and retries only the failed photo', async () => {
  for (const failure of [{ data: null, error: 'network' }, new Error('network')]) {
    const { photos, writes } = fixture([undefined, failure])
    const raw = encodeNoticeArticle(article(['a.png', 'b.png'].map(name => photo(photos.add(png(name))))))
    await assert.rejects(photos.prepare(raw, true), /network/)
    assert.deepEqual(writes, ['a.png', 'b.png'])
    const retry = await photos.prepare(raw, true)
    assert.doesNotMatch(retry, /blob:/)
    assert.deepEqual(writes, ['a.png', 'b.png', 'b.png'])
    assert.equal(publicNoticeArticle(retry).blocks.length, 2)
  }
})

test('unsafe storage responses are rejected before any draft URL can be published', async () => {
  const { photos } = fixture([{ data: { publicUrl: 'javascript:void(0)' }, error: null }])
  const raw = encodeNoticeArticle(article([photo(photos.add(png('one.png')))]))
  await assert.rejects(photos.prepare(raw, false), /주소/)
  const retry = editNoticeArticle(await photos.prepare(raw, false))
  assert.equal(retry.blocks[0].url, 'https://example.org/one.png')
})

test('only the editing draft renders its own staged photos and web addresses match publication', () => {
  const { photos } = fixture()
  const staged = photos.add(png('one.png'))
  const content = article([photo(staged), photo('blob:old'), link(staged), link(' https://EXAMPLE.org '), photo('https://example.org/two.png')])
  const visible = [link('https://example.org/'), photo('https://example.org/two.png')]
  assert.equal(photos.imageUrl(staged), staged)
  assert.equal(photos.imageUrl('blob:old'), null)
  assert.deepEqual(photos.preview(content).blocks, [photo(staged), ...visible])
  assert.deepEqual(publicNoticeArticle(encodeNoticeArticle(content)).blocks, visible)
  photos.clear()
  assert.equal(photos.imageUrl(staged), null)
  assert.deepEqual(photos.preview(content).blocks, visible)
})

test('public blocks expose the expected fields only, keep line breaks and reject control characters', () => {
  const paragraph = { type: 'paragraph', text: '첫 줄\r\n\t둘째 줄' }
  const url = 'https://example.org/'
  const rejected = [
    { type: 'heading', text: '제목\u0007' }, photo(url, '설명\u007f'), { ...photo(url), caption: '설명\u202e' },
    link(url, '공연\u0080'), link(url + '%0D'), photo(url + '\n'), photo(url, '설명\t'), link(url, '공연\n'),
  ]
  for (const block of rejected) assert.match(validateNoticeArticle(article([paragraph, block])), /2번째/)
  const content = article([{ ...paragraph, url }, ...rejected, { ...link(url), attr: 'extra' }], { summary: '요약\u0000', importantUntil: '2027-02-30' })
  const projected = publicNoticeArticle(encodeNoticeArticle(content))
  assert.deepEqual(projected, article([paragraph, link(url)]))
  assert.match(validateNoticeArticle({ ...content, importantUntil: '' }), /요약/)
  const extra = article([{ ...photo(url), text: 5 }, { type: 'divider', text: null }])
  assert.equal(validateNoticeArticle(editNoticeArticle(encodeNoticeArticle(extra))), undefined)
  assert.deepEqual(publicNoticeArticle(encodeNoticeArticle(extra)), article([photo(url), { type: 'divider' }]))
})

test('cancelling revokes all staged previews exactly once and invalidates old form content', async () => {
  const { photos, writes, revoked } = fixture()
  const a = photos.add(png('one.png'))
  const b = photos.add(png('two.png'))
  const raw = encodeNoticeArticle(article([photo(a)]))
  photos.clear()
  photos.clear()
  assert.deepEqual(revoked, [a, b])
  assert.match(photos.validate(raw), /사진/)
  await assert.rejects(photos.prepare(raw, true), /사진/)
  assert.deepEqual(writes, [])
})
