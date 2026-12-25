import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'

// Exercise the real CMS and Storage helpers, without credentials or network access.
const fixture = '__smycGalleryBatchTest'
const vite = await createServer({
  appType: 'custom', configFile: false, envDir: false, logLevel: 'silent',
  cacheDir: 'node_modules/.vite-gallery-batch-test',
  server: { middlewareMode: true },
  plugins: [{
    name: 'gallery-batch-fixture', enforce: 'pre',
    resolveId(source) {
      if (source === './auth') return '\0gallery-test-auth'
      if (source === '../hooks/usePublicData') return '\0gallery-test-cache'
    },
    load(id) {
      if (id === '\0gallery-test-auth') return `
        export const SUPABASE_SETUP_MESSAGE = 'test'
        export const getSupabaseClientSafe = () => ({ data: globalThis.${fixture}.client, error: null })
      `
      if (id === '\0gallery-test-cache') return `
        export function invalidatePublicDataCache() { globalThis.${fixture}.invalidations++ }
      `
    },
  }],
})
after(async () => { delete globalThis[fixture]; await vite.close() })
const { uploadGalleryPhoto } = await vite.ssrLoadModule('/src/lib/galleryBatchUpload.ts')
const { runGalleryBatch, selectGalleryFiles } = await vite.ssrLoadModule('/src/components/admin/galleryBatchQueue.ts')
const { readGalleryCategory } = await vite.ssrLoadModule('/src/lib/galleryCategory.ts')

function setup() {
  const state = {
    invalidations: 0, stages: [], inserts: [], uploads: [], reads: [], rows: new Map(),
    uploadError: null, insertError: null, readError: null, lostResponse: false,
  }
  const client = {
    storage: {
      from: bucket => ({
        async upload(path, file, options) {
          state.uploads.push({ bucket, path, file, options })
          return { error: state.uploadError }
        },
        getPublicUrl: path => ({ data: { publicUrl: `https://example.invalid/storage/v1/object/public/${bucket}/${path}` } }),
      }),
    },
    from: table => ({
      insert(payload) {
        state.inserts.push({ table, payload })
        return { select: () => ({ single: async () => {
          if (state.insertError) return { data: null, error: state.insertError }
          state.rows.set(payload.id, payload)
          if (state.lostResponse) throw new Error('internal-diagnostic')
          return { data: payload, error: null }
        } }) }
      },
      select: () => ({ eq: (column, id) => ({ maybeSingle: async () => {
        state.reads.push({ table, column, id })
        return { data: state.rows.get(id) ?? null, error: state.readError }
      } }) }),
    }),
  }
  const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2n1cAAAAASUVORK5CYII=', 'base64')
  const input = {
    file: new File([pngBytes], '공연 #1.PNG', { type: 'image/png' }),
    title: '  커튼콜  ', displayOrder: 8,
    settings: { parent: '정기연주회', album: '제12회 정기연주회', isVisible: false },
    onStage: stage => state.stages.push(stage),
  }
  globalThis[fixture] = Object.assign(state, { client })
  return { state, input }
}

test('pausing finishes only in-flight photos and resuming keeps their original order', async () => {
  const { input, state } = setup()
  const files = Array.from({length: 5}, (_, index) => new File([input.file], `무대 ${index}.png`, { type: 'image/png' }))
  const { accepted, rejected } = selectGalleryFiles([], [...files, files[0], new File([], 'empty.jpg')])
  assert.equal(rejected.length, 2)
  const items = [...accepted]
  const update = (index, item) => { items[index] = item }
  const pause = new AbortController()
  const uploading = runGalleryBatch(accepted, input.settings, 8, pause.signal, update)
  pause.abort()
  assert.equal(await uploading, 2)
  assert.deepEqual(items.map(item => item.status), ['saved', 'saved', 'pending', 'pending', 'pending'])
  assert.equal(await runGalleryBatch([...items], input.settings, 8, new AbortController().signal, update), 3)
  assert.equal(state.uploads.length, 5)
  assert.equal(state.rows.size, 5)
  assert.deepEqual(state.inserts.map(row => row.payload.display_order).sort((a,b) => a-b), [8,9,10,11,12])
  assert.ok(state.inserts.every(row => row.payload.title === input.settings.album))
})

test('one image per gallery row, shared album, distinct order, explicit visibility and nullable fields', async () => {
  const { input, state } = setup()
  const first = await uploadGalleryPhoto(input)
  const next = await uploadGalleryPhoto({
    ...input, title: '', displayOrder: 9,
    settings: { ...input.settings, isVisible: true, takenAt: '2026-12-21', description: '  무대  ', relatedConcertId: 'concert-id' },
  })
  assert.equal(first.error, null)
  assert.equal(next.error, null)
  assert.deepEqual(state.stages, ['uploading', 'saving', 'uploading', 'saving'])
  assert.equal(state.uploads.length, 2)
  const upload = state.uploads[0]
  assert.equal(upload.bucket, 'site-images')
  assert.match(upload.path, /^gallery\/[a-zA-Z0-9-]+\.png$/)
  assert.equal(upload.options.upsert, false)
  assert.equal(first.receipt.path, upload.path)
  assert.equal(first.receipt.publicUrl, first.data.image_url)
  assert.match(first.data.id, /^[0-9a-f-]{36}$/)
  assert.notEqual(first.data.id, next.data.id)
  assert.deepEqual(readGalleryCategory(first.data.category), { parent: input.settings.parent, album: input.settings.album })
  assert.deepEqual(state.inserts[0], { table: 'gallery', payload: {
    id: first.receipt.id, image_url: first.receipt.publicUrl, title: '커튼콜', category: first.data.category,
    display_order: 8, is_visible: false, description: null, taken_at: null, related_concert_id: null,
  } })
  assert.deepEqual(next.data, {
    id: next.receipt.id, image_url: next.receipt.publicUrl, title: input.settings.album, category: first.data.category,
    display_order: 9, is_visible: true, description: '무대', taken_at: '2026-12-21', related_concert_id: 'concert-id',
  })
  assert.equal(state.invalidations, 2)
})

test('invalid content or display order never causes a write, and storage errors never create a row', async () => {
  const { input, state } = setup()
  for (const change of [
    { file: new File(['not an image'], 'renamed.jpg', { type: 'image/jpeg' }) },
    { file: new File(['x'], 'wrong.svg', { type: 'image/svg+xml' }) },
    { file: new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'huge.png', { type: 'image/png' }) },
    { displayOrder: 2147483648 }, { displayOrder: 1.5 },
  ]) {
    assert.ok((await uploadGalleryPhoto({ ...input, ...change })).error)
  }
  assert.equal(state.uploads.length, 0)
  state.uploadError = { message: 'internal-diagnostic', status: 403 }
  const result = await uploadGalleryPhoto(input)
  assert.match(result.error, /권한/)
  assert.equal(result.receipt, undefined)
  assert.equal(state.inserts.length, 0)
  assert.equal(state.invalidations, 0)
})

test('a rejected insert reuses the original storage URL and row ID on retry', async () => {
  const { input, state } = setup()
  state.insertError = { code: '42501', message: 'internal-diagnostic' }
  const failed = await uploadGalleryPhoto(input)
  assert.match(failed.error, /권한/)
  assert.equal(state.invalidations, 0)
  state.insertError = null
  const retried = await uploadGalleryPhoto({ ...input, receipt: failed.receipt })
  assert.equal(retried.error, null)
  assert.deepEqual(state.stages, ['uploading', 'saving', 'saving'])
  assert.deepEqual(state.reads, [{ table: 'gallery', column: 'id', id: failed.receipt.id }])
  assert.equal(state.uploads.length, 1)
  assert.deepEqual(state.inserts[1], state.inserts[0])
  assert.equal(state.invalidations, 1)
})

test('an invalid retry receipt cannot supply a different URL or storage folder', async () => {
  const { input, state } = setup()
  for (const [path, publicUrl] of [
    ['gallery/photo.png', 'https://unrelated.invalid/photo.png'],
    ['gallery/../hero/photo.png', 'https://example.invalid/storage/v1/object/public/site-images/gallery/../hero/photo.png'],
  ]) {
    const result = await uploadGalleryPhoto({ ...input, receipt: { id: crypto.randomUUID(), path, publicUrl } })
    assert.ok(result.error)
  }
  assert.equal(state.uploads.length + state.reads.length + state.inserts.length, 0)
})

test('a lost save response can be confirmed without repeating the insert or overwriting existing photos', async () => {
  const { input, state } = setup()
  state.lostResponse = true
  const failed = await uploadGalleryPhoto(input)
  assert.ok(failed.receipt && failed.error)
  assert.doesNotMatch(failed.error, /internal-diagnostic/)
  const retry = { ...input, receipt: failed.receipt }
  state.readError = { message: 'internal-diagnostic' }
  const unconfirmed = await uploadGalleryPhoto(retry)
  assert.ok(unconfirmed.error)
  assert.doesNotMatch(unconfirmed.error, /internal-diagnostic/)
  assert.deepEqual(unconfirmed.receipt, failed.receipt)
  state.readError = null
  const recovered = await uploadGalleryPhoto(retry)
  assert.equal(recovered.error, null)
  assert.equal(recovered.data.id, failed.receipt.id)
  state.rows.set(failed.receipt.id, { ...recovered.data, image_url: 'https://example.invalid/different.png' })
  assert.ok((await uploadGalleryPhoto(retry)).error)
  assert.equal(state.uploads.length, 1)
  assert.equal(state.inserts.length, 1)
  assert.equal(state.invalidations, 1)
})
