import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

const vite = await createServer({
  appType: 'custom', configFile: false, logLevel: 'silent',
  cacheDir: 'node_modules/.vite-admin-help', server: { middlewareMode: true },
})
after(() => vite.close())
const load = path => vite.ssrLoadModule('/src/' + path)
const { helpGuides, helpTopics, searchHelp } = await load('pages/admin/adminHelp.ts')
const { AdminHelpPage } = await load('pages/admin/AdminHelpPage.tsx')
const { noticeAttachmentTypes, noticeAttachmentLimit } = await load('lib/noticeResources.ts')

function render(path) {
  return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(AdminHelpPage)))
}

test('help matches titles, instructions, aliases and mixed-width queries, scoped by topic', () => {
  for (const [query, expected] of [
    ['ＰＤＦ', 'files'], ['블 로 그', 'notice'], ['공지 대표 사진', 'cover'],
    ['공지사진 업로드', 'article-photo'], ['YouTube', 'video'], ['직접 수정한 문구', 'popup'],
    ['업로드 실패', 'file-errors'], ['게시 이력', 'publish'], ['사진 교체', 'photos'],
    ['포스터만 표시', 'slide'], ['모바일 포스터', 'slide'],
  ]) {
    assert.ok(searchHelp(query).some(row => row.id === expected), query)
  }
  assert.deepEqual(searchHelp('   '), helpGuides)
  assert.deepEqual(searchHelp('PDF', '사진·영상'), [])
  assert.equal(searchHelp('홈 팝업에 공지 글 연결하기')[0]?.id, 'popup')
})

test('the menu search query reaches the expanded guide, with safe links and keyboard controls', () => {
  const html = render('/admin/help?q=pdf')
  assert.match(html, /type="search"[^>]*value="pdf"/)
  assert.match(html, /aria-label="검색어 지우기"/)
  assert.match(html, /<details [^>]*open=/)
  assert.match(html, /href="\/admin\/notices"/)
  assert.ok(html.includes(noticeAttachmentTypes))
  assert.ok(html.includes(`최대 ${noticeAttachmentLimit}개`))
  const empty = render('/admin/help?q=%3Cscript%3E')
  assert.match(empty, /검색·주제 초기화/)
  assert.doesNotMatch(empty, /<script>|<details/)
})

test('task links stay within the existing CMS and the guides distinguish staged upload from separate publishing', () => {
  assert.equal(new Set(helpGuides.map(item => item.id)).size, helpGuides.length)
  for (const topic of helpTopics) assert.ok(searchHelp('', topic).length > 0)
  for (const item of helpGuides) {
    assert.ok(item.steps.length >= 3)
    if (item.topic !== '문제 해결') assert.ok(item.links.length > 0, item.id)
    for (const link of item.links) assert.match(link.href, /^\/admin(?:\/|$)/)
  }
  const steps = id => helpGuides.find(item => item.id === id).steps.join(' ')
  assert.match(steps('article-photo'), /대체 텍스트.*미리보기.*저장/)
  assert.match(steps('cover'), /사진 교체.*원래 사진으로.*저장/)
  assert.match(steps('gallery'), /선택한 이미지 업로드.*저장/)
  assert.match(steps('photos'), /사진 초안 저장.*사진 게시.*사진 저장·적용/)
})

test('every visible menu leads to illustrated steps with a local screenshot', async () => {
  const { adminNavigation } = await load('constants/navigation.ts')
  for (const { href } of adminNavigation) {
    const html = render('/admin/help?menu=' + encodeURIComponent(href))
    assert.match(html, /<details [^>]*open=/, href)
    assert.ok(helpGuides.some(guide => guide.links.some(link => link.href === href)), href)
  }
  for (const { id, example } of helpGuides) {
    assert.ok(example?.caption, id)
    assert.match(example.src, /^\/images\/admin-help\/[a-z0-9-]+\.(jpg|webp)$/)
    assert.ok(existsSync(new URL('../../../public' + example.src, import.meta.url)), example.src)
  }
})
