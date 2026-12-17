import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const vite = await createServer({ configFile: false, appType: 'custom', logLevel: 'silent', server: { middlewareMode: true } })
after(() => vite.close())
const { adminHelpHref, searchAdminMenus } = await vite.ssrLoadModule('/src/components/admin/adminMenuSearchModel.ts')
const { adminNavigationGroups } = await vite.ssrLoadModule('/src/constants/navigation.ts')

test('blank search mirrors the sidebar in order, returning menu metadata only', () => {
  assert.deepEqual(searchAdminMenus('  '), adminNavigationGroups.flatMap(group =>
    group.items.map(({ label, href }) => ({ label, href, group: group.label }))))
  assert.deepEqual(searchAdminMenus('operator@example.invalid'), [])
})

test('Korean task names and English synonyms lead to the appropriate menu', () => {
  for (const [term, href] of [
    ['사 진 교체', '/admin/photos'], ['팝업 만들기', '/admin/popups'],
    ['팝업 사진 올리기', '/admin/popups'], ['팝업 이미지 업로드', '/admin/popups'],
    ['공지 대표 이미지', '/admin/notices'], ['PDF 첨부', '/admin/notices'],
    ['공지 작성', '/admin/notices'], ['입단 신청', '/admin/join-applications'],
    ['입단 안내', '/admin/join'], ['공연 사진', '/admin/gallery'],
    ['유튜브', '/admin/videos'], ['ＹｏｕＴｕｂｅ', '/admin/videos'],
    ['공연 의뢰', '/admin/contacts'], ['비밀번호', '/admin/account'],
  ]) assert.equal(searchAdminMenus(term)[0]?.href, href, term)
})

test('related results remain available and direct label matches come first', () => {
  const paths = term => searchAdminMenus(term).map(item => item.href)
  assert.equal(paths('공지')[0], '/admin/notices')
  assert.ok(paths('공지').includes('/admin/popups'))
  assert.ok(paths('사진').includes('/admin/gallery'))
  assert.ok(paths('입단').includes('/admin/join-applications'))
  assert.ok(paths('입단').includes('/admin/join'))
  assert.ok(paths('접수함').includes('/admin/support-pledges'))
})

test('help keeps the original query as a single encoded value', () => {
  assert.equal(adminHelpHref('  '), '/admin/help')
  const query = '홈 사진 + 공지 & #1?'
  const url = new URL(adminHelpHref(query), 'https://example.invalid')
  assert.equal(url.pathname, '/admin/help')
  assert.deepEqual([...url.searchParams], [['q', query]])
  assert.equal(url.hash, '')
})
