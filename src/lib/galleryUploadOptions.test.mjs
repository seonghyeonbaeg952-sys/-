import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const vite = await createServer({
  appType: 'custom',
  configFile: false,
  envDir: false,
  logLevel: 'silent',
  server: { middlewareMode: true },
  plugins: [{
    name: 'gallery-options-fixture',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === './auth' && importer?.replaceAll('\\', '/').endsWith('/src/lib/cms.ts')) {
        return '\0gallery-options-auth'
      }
    },
    load(id) {
      if (id === '\0gallery-options-auth') {
        return 'export const SUPABASE_SETUP_MESSAGE = "test"; export const getSupabaseClientSafe = () => ({data: globalThis.__smycGalleryOptionsClient})'
      }
    },
  }],
})
after(async () => {
  delete globalThis.__smycGalleryOptionsClient
  await vite.close()
})
const { loadGalleryRows, loadGalleryUploadOptions } = await vite.ssrLoadModule('/src/lib/galleryUploadOptions.ts')

function fixture(rows, failAt = -1) {
  const calls = []
  globalThis.__smycGalleryOptionsClient = {
    from(table) {
      const call = { table, order: [] }
      calls.push(call)
      return {
        select(columns) { call.columns = columns; return this },
        order(column, { ascending }) { call.order.push([column, ascending]); return this },
        range(start, end) {
          call.range = [start, end]
          if (start === failAt) return { data: null, error: { status: 403 } }
          return { data: rows.slice(start, end + 1), error: null }
        },
      }
    },
  }
  return calls
}

test('empty galleries start at zero and fetch only the suggestion fields', async () => {
  const calls = fixture([])
  assert.deepEqual(await loadGalleryUploadOptions(), { data: { albums: [], nextOrder: 0 }, error: null })
  assert.deepEqual(calls, [{
    table: 'gallery', columns: 'title,category,display_order',
    order: [['display_order', false], ['id', true]], range: [0, 99],
  }])
})

test('catalog loads all photos in stable order including private items, without exposing partial pages on error', async () => {
  const rows = Array.from({ length: 201 }, (_, id) => ({ id: String(id), display_order: 2, is_visible: id !== 200 }))
  const calls = fixture(rows)
  assert.deepEqual(await loadGalleryRows(), { data: rows, error: null })
  assert.deepEqual(calls.map(call => call.range), [[0, 99], [100, 199], [200, 299]])
  for (const call of calls) {
    assert.equal(call.table, 'gallery')
    assert.equal(call.columns, '*')
    assert.deepEqual(call.order, [['display_order', true], ['id', true]])
  }
  fixture(rows, 100)
  const denied = await loadGalleryRows()
  assert.equal(denied.data, null)
  assert.ok(denied.error)
})

test('100-row pages preserve the highest order and unique album names within each parent', async () => {
  const rows = [
    { category: null, title: null, display_order: 420 },
    ...Array.from({ length: 99 }, () => ({ category: '제12회 정기연주회', title: '현장', display_order: 3 })),
    { category: '{"collection":"정기연주회","album":"제12회 정기연주회"}', title: '연습', display_order: 3 },
    { category: '{"collection":"해외 공연","album":"제12회 정기연주회"}', title: null, display_order: 3 },
    { category: 'practice', title: ' 발성 연습 ', display_order: 2 },
    { category: '{"collection":"기획 공연","album":"practice"}', title: '연습 사진', display_order: 2 },
    { category: null, title: '2026 겨울수련회', display_order: 1 },
    { category: '{"collection":"정기연주회","album":""}', title: '제11회', display_order: 0 },
  ]
  const calls = fixture(rows)
  assert.deepEqual(await loadGalleryUploadOptions(), { data: {
    albums: [
      { parent: '정기연주회', album: '제12회 정기연주회' },
      { parent: '해외 공연', album: '제12회 정기연주회' },
      { parent: '연습', album: '발성 연습' },
      { parent: '기획 공연', album: 'practice' },
      { parent: '수련회', album: '2026 겨울수련회' },
      { parent: '정기연주회', album: '제11회' },
    ],
    nextOrder: 421,
  }, error: null })
  assert.deepEqual(calls.map(call => call.range), [[0, 99], [100, 199]])
})

test('permission or network errors never expose partial options or invent a start order', async () => {
  fixture(Array(100).fill({ category: '공연', title: '사진', display_order: 1 }), 100)
  const denied = await loadGalleryUploadOptions()
  assert.equal(denied.data, null)
  assert.ok(denied.error)
  globalThis.__smycGalleryOptionsClient = { from() { throw new Error('transport details') } }
  const interrupted = await loadGalleryUploadOptions()
  assert.equal(interrupted.data, null)
  assert.match(interrupted.error, /연결/)
  assert.doesNotMatch(interrupted.error, /transport details/)
})
