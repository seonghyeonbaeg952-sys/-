import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

const rows = {
  notices: [
    { is_important: true, is_visible: true },
    { is_important: true, is_visible: true, content: 'SMYC_NOTICE_V1:{"summary":"","importantUntil":"2000-01-01","blocks":[]}' },
    { is_important: true, is_visible: false },
    { is_important: false, is_visible: true },
  ],
  join_applications: [
    { status: 'new', is_archived: false }, { status: 'contacted', is_archived: false },
    { status: 'audition_guided', is_archived: false }, { status: 'on_hold', is_archived: false },
    { status: 'done', is_archived: false }, { status: 'new', is_archived: true },
  ],
}
globalThis.__dashboardCounter = async ({ table, filters = [], inFilters = [] }) => ({
  data: (rows[table] ?? []).filter(row => filters.every(f => row[f.column] === f.value) && inFilters.every(f => f.values.includes(row[f.column]))).length,
  error: null,
})
const vite = await createServer({ configFile: false, envDir: false, appType: 'custom', logLevel: 'silent', server: { middlewareMode: true }, plugins: [{
  name: 'dashboard-count-transport', enforce: 'pre',
  resolveId(id) { if (id.endsWith('/lib/cms') || id === './cms') return '\0dashboard-count-transport' },
  load(id) { if (id === '\0dashboard-count-transport') return 'export const countRows=(options)=>globalThis.__dashboardCounter(options)' },
}] })
after(async () => { delete globalThis.__dashboardCounter; await vite.close() })
const mod = await vite.ssrLoadModule('/src/lib/cmsDashboard.ts')
const render = component => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(component)))

test('the dashboard distinguishes marked public notices from currently pinned posts', async () => {
  const { AdminDashboardPage } = await vite.ssrLoadModule('/src/pages/admin/AdminDashboardPage.tsx')
  assert.equal((await mod.loadDashboardSummary()).summary.importantNotices, 2)
  const html = render(AdminDashboardPage)
  assert.match(html, /href="\/admin\/notices"[^>]*>.*중요 표시한 공개 공지.*고정 기간이 끝난 공지도 포함/s)
})

test('account settings describe the password actions available today', async () => {
  const { AdminAccountPage } = await vite.ssrLoadModule('/src/pages/admin/AdminAccountPage.tsx')
  const html = render(AdminAccountPage)
  assert.match(html, /현재 비밀번호/)
  assert.match(html, /autoComplete="current-password"/i)
  assert.equal(html.match(/minLength="15"/gi)?.length, 2)
  assert.equal(html.match(/type="password"/gi)?.length, 3)
  assert.match(html, /새 비밀번호 확인/)
  assert.match(html, /비밀번호 변경/)
  assert.match(html, /로그아웃 후 다시 로그인/)
  assert.doesNotMatch(html, /re-auth|이후 Supabase|확장합니다/)
})

test('dashboard counts all non-completed admissions but excludes archived receipts', async () => {
  assert.equal(typeof mod.loadDashboardSummary, 'function')
  const result = await mod.loadDashboardSummary()
  assert.equal(result.summary.joinApplications, 4)
  assert.equal(result.failedCount, 0)
})
test('one failed count does not freeze the dashboard or erase successful counts', async () => {
  assert.equal(typeof mod.loadDashboardSummary, 'function')
  globalThis.__dashboardCounter = async ({ table }) => { if (table === 'contacts') throw new Error('private SQL detail'); return { data: 2, error: null } }
  const result = await mod.loadDashboardSummary()
  assert.equal(result.summary.contacts, null)
  assert.equal(result.summary.joinApplications, 2)
  assert.equal(result.failedCount, 1)
  assert.doesNotMatch(JSON.stringify(result), /private SQL detail/)
})
