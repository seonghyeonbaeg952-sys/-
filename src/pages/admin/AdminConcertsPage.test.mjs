import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'

const require = createRequire(import.meta.url)
const dataModule = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`

async function loadModule(file, imports = {}) {
  const source = await readFile(new URL(file, import.meta.url), 'utf8')
  let { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  })
  for (const [specifier, url] of Object.entries(imports)) {
    outputText = outputText.replaceAll(`'${specifier}'`, `'${url}'`).replaceAll(`"${specifier}"`, `"${url}"`)
  }
  return dataModule(outputText)
}

const { AdminConcertsPage } = await import(await loadModule('./AdminConcertsPage.tsx', {
  'react/jsx-runtime': pathToFileURL(require.resolve('react/jsx-runtime')).href,
  '../../components/admin/AdminCrudListPage': dataModule('export function AdminCrudListPage() { return null }'),
  '../../components/admin/AdminImagePreview': dataModule('export function AdminImagePreview() { return null }'),
  '../../components/concerts/concertScheduleModel': await loadModule('../../components/concerts/concertScheduleModel.ts', {
    '../../utils/publicSearch': await loadModule('../../utils/publicSearch.ts'),
  }),
  '../../lib/joinRecruitment': await loadModule('../../lib/joinRecruitment.ts'),
}))

const { fields, preparePayload, validatePayload } = AdminConcertsPage().props
const bookingUrl = 'https://nol.yanolja.com/ticket/products/26016834'

test('the concert admin displays and saves the opening time in Seoul time', () => {
  const field = fields.find(({ name }) => name === 'ticket_opens_at')
  assert.equal(field?.type, 'datetime-local')
  assert.match(field.label, /한국 시간/)
  assert.equal(field.formatValue('2026-11-23T02:00:00Z'), '2026-11-23T11:00')

  const row = { ticket_url: null, ticket_opens_at: null }
  const payload = preparePayload({ ticket_url: ` ${bookingUrl} `, ticket_opens_at: '2026-11-23T11:00' }, row)
  assert.deepEqual(payload, { ticket_url: bookingUrl, ticket_opens_at: '2026-11-23T02:00:00.000Z' })
  assert.equal(validatePayload(payload, row), null)
})

test('an unchanged opening time keeps its seconds, and administrators can clear it', () => {
  const row = { ticket_url: bookingUrl, ticket_opens_at: '2026-11-23T11:00:15+09:00' }
  assert.equal(preparePayload({ ticket_opens_at: '2026-11-23T11:00' }, row).ticket_opens_at, row.ticket_opens_at)
  assert.deepEqual(preparePayload({ ticket_url: ' ', ticket_opens_at: '' }, row), { ticket_url: null, ticket_opens_at: null })
})

test('invalid booking fields fail validation and legacy records can still save ordinary changes', () => {
  const row = { ticket_opens_at: null }
  assert.match(validatePayload(preparePayload({ ticket_url: 'javascript:alert(1)' }, row), row), /예매 링크/)
  assert.match(validatePayload(preparePayload({ ticket_opens_at: '2026-02-30T11:00' }, row), row), /예매 시작/)

  const legacy = { id: 'legacy-concert' }
  const fields = { title: '정기연주회', ticket_opens_at: null }
  assert.deepEqual(preparePayload(fields, legacy), { title: fields.title })
  assert.deepEqual(preparePayload(fields, null), { title: fields.title })
  assert.match(validatePayload(preparePayload({ ticket_opens_at: '2026-11-23T11:00' }, legacy), legacy), /데이터베이스/)
})
