import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'

const require = createRequire(import.meta.url)
const dataModule = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
const reactRuntime = pathToFileURL(require.resolve('react/jsx-runtime')).href
const source = await readFile(new URL('./AdminSmsNotificationStatus.tsx', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
})

async function renderStatus(data) {
  const fixtures = dataModule(`
    let snapshot
    let pending
    export function useState() { return [snapshot ?? null, value => { snapshot = value }] }
    export function useEffect(effect) { pending = effect }
    export function runEffect() { pending() }
    export function Card({ children }) { return children }
    export function getSupabaseClientSafe() { return { data: { rpc(name) {
      if (name !== 'admin_get_sms_notification_status') throw new Error(name)
      return Promise.resolve({ data: ${JSON.stringify(data)}, error: null })
    } } } }
  `)
  const hydrated = outputText.replace(/(['"])(react\/jsx-runtime|react|\.\.\/\.\.\/lib\/auth|\.\.\/common\/Card)\1/g,
    (_, quote, specifier) => `${quote}${specifier === 'react/jsx-runtime' ? reactRuntime : fixtures}${quote}`)
  const { AdminSmsNotificationStatus } = await import(dataModule(hydrated))
  const { runEffect } = await import(fixtures)
  const props = { refreshToken: 0 }
  AdminSmsNotificationStatus(props)
  runEffect()
  await new Promise(setImmediate)
  return renderToStaticMarkup(AdminSmsNotificationStatus(props))
}

const status = { enabled: true, pending_count: 1, needs_review_count: 0, last_accepted_at: '2026-12-01T07:38:00Z' }

test('paused schedule preserves queue and last Solapi admission without implying handset delivery', async () => {
  const html = await renderStatus({ ...status, schedule_active: false })
  assert.match(html, /자동 발송 일시 중지/)
  assert.match(html, /<dd[^>]*>1건<\/dd>/)
  assert.match(html, /<dd[^>]*>0건<\/dd>/)
  assert.match(html, /<time dateTime="2026-12-01T07:38:00Z"/)
  assert.match(html, /솔라피 최근 접수/)
  assert.match(html, /휴대폰 전달 결과는 솔라피 발송 내역/)
})

test('other valid status responses distinguish active, unconfirmed and unconfigured schedules', async () => {
  assert.match(await renderStatus({ ...status, schedule_active: true }), /자동 발송 켜짐/)
  assert.match(await renderStatus({ ...status, schedule_active: null }), /자동 발송 일정 확인 필요/)
  assert.match(await renderStatus(status), /자동 발송 상태 확인 필요/)
  assert.match(await renderStatus({ ...status, enabled: false, schedule_active: true }), /설정 필요/)
  assert.match(await renderStatus({ ...status, schedule_active: 'false' }), /문자 알림 설정을 확인할 수 없습니다/)
})
