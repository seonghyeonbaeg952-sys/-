import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { createServer } from 'vite'

const vite = await createServer({
  appType: 'custom', configFile: false, envDir: false, logLevel: 'silent',
  cacheDir: 'node_modules/.vite-gallery-edit-test',
  server: { middlewareMode: true },
  plugins: [{
    name: 'gallery-edit-fixture', enforce: 'pre',
    resolveId(source) {
      if (source === './auth') return '\0gallery-edit-auth'
      if (source === '../hooks/usePublicData') return '\0gallery-edit-cache'
    },
    load(id) {
      if (id === '\0gallery-edit-auth') return 'export const getSupabaseClientSafe = () => ({ data: globalThis.__galleryEdit.client })'
      if (id === '\0gallery-edit-cache') return 'export function invalidatePublicDataCache() { globalThis.__galleryEdit.invalidations++ }'
    },
  }],
})
after(async () => { delete globalThis.__galleryEdit; await vite.close() })
const { updateGalleryCategories } = await vite.ssrLoadModule('/src/lib/galleryBatchEdit.ts')

const destination = { parent: '  정기연주회 ', album: ' 제12회 「성탄」 ' }
const category = JSON.stringify({ collection: '정기연주회', album: '제12회 「성탄」' })
const photo = (category = null) => ({ id: crypto.randomUUID(), category })

// Use the real JS client to check PostgREST filters and bodies without sending requests.
function setup(respond) {
  const state = { calls: [], invalidations: 0 }
  state.client = createClient('https://gallery.invalid', 'fixture', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (url, options) => {
      const { pathname, searchParams } = new URL(url)
      const call = {
        pathname, method: options.method,
        ids: searchParams.get('id')?.match(/^in\.\((.+)\)$/)?.[1].split(','),
        previous: searchParams.get('category'),
        select: searchParams.get('select'),
        body: options.body ? JSON.parse(options.body) : undefined,
      }
      state.calls.push(call)
      return respond(call, state.calls.length)
    } },
  })
  globalThis.__galleryEdit = state
  return state
}

test('only selected IDs and the original categories match, including null and special characters', async () => {
  const previous = JSON.stringify({ collection: '겨울 & 여름', album: '1, 2 (첫날) + #3' })
  const rows = [photo(), photo(previous), photo(), photo('practice')]
  const state = setup(call => Response.json(call.ids.map(id => ({ id }))))
  const result = await updateGalleryCategories([...rows, rows[0]], destination)
  assert.deepEqual(result, { savedIds: rows.map(row => row.id), failures: [] })
  assert.deepEqual(state.calls.map(call => [call.ids, call.previous]), [
    [[rows[0].id, rows[2].id], 'is.null'], [[rows[1].id], 'eq.' + previous], [[rows[3].id], 'eq.practice'],
  ])
  for (const call of state.calls) {
    assert.equal(call.pathname, '/rest/v1/gallery')
    assert.equal(call.method, 'PATCH')
    assert.equal(call.select, 'id')
    assert.deepEqual(call.body, { category })
  }
  assert.equal(state.invalidations, 1)
})

test('a deleted or concurrently moved photo is not overwritten, unchanged destinations are read-only', async () => {
  const rows = [photo(), photo(), photo(), photo(category)]
  const state = setup(call => {
    if (call.method === 'PATCH') return Response.json([{ id: rows[0].id }])
    return Response.json(call.ids.includes(rows[1].id) ? [{ ...rows[1], category: '다른 앨범' }] : [rows[3]])
  })
  const result = await updateGalleryCategories(rows, destination)
  assert.deepEqual(result.savedIds, [rows[0].id, rows[3].id])
  assert.deepEqual(result.failures.map(row => row.id), [rows[1].id, rows[2].id])
  assert.ok(result.failures.every(row => row.error.includes('새로고침')))
  assert.deepEqual(state.calls.map(call => [call.method, call.ids]), [
    ['PATCH', rows.slice(0, 3).map(row => row.id)], ['GET', [rows[1].id, rows[2].id]], ['GET', [rows[3].id]],
  ])
  assert.equal(state.invalidations, 1)
})

test('large selections are chunked and a denied chunk does not misreport the others', async () => {
  const rows = Array.from({ length: 63 }, () => photo('공연'))
  const state = setup((call, count) => count === 2
    ? Response.json({ code: '42501', message: 'internal-diagnostic' }, { status: 403 })
    : Response.json(call.ids.map(id => ({ id }))))
  const result = await updateGalleryCategories(rows, destination)
  assert.deepEqual(state.calls.map(call => call.ids.length), [25, 25, 13])
  assert.equal(result.savedIds.length, 38)
  assert.deepEqual(result.failures.map(row => row.id), state.calls[1].ids)
  assert.ok(result.failures.every(row => row.error.includes('권한') && !row.error.includes('internal-diagnostic')))
})

test('a lost response is recovered by checking the current category on retry', async () => {
  const row = photo('이전')
  const state = setup((call, count) => {
    if (count === 1) throw new Error('internal-diagnostic')
    return Response.json(call.method === 'PATCH' ? [] : [{ ...row, category }])
  })
  const first = await updateGalleryCategories([row], destination)
  assert.match(first.failures[0].error, /다시 시도/)
  assert.equal(state.invalidations, 0)
  assert.deepEqual(await updateGalleryCategories([row], destination), { savedIds: [row.id], failures: [] })
  assert.deepEqual(state.calls[0], state.calls[1])
  assert.equal(state.invalidations, 1)
})

test('invalid destination, empty selection and missing config do not touch the database', async () => {
  const state = setup(() => Response.json([]))
  assert.deepEqual(await updateGalleryCategories([], destination), { savedIds: [], failures: [] })
  for (const field of ['parent', 'album']) {
    const result = await updateGalleryCategories([photo()], { ...destination, [field]: '   ' })
    assert.match(result.failures[0].error, /입력/)
  }
  state.client = null
  assert.match((await updateGalleryCategories([photo()], destination)).failures[0].error, /연결/)
  assert.equal(state.calls.length + state.invalidations, 0)
})
