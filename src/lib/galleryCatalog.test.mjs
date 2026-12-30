import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const vite = await createServer({
  appType: 'custom', configFile: false, envDir: false, logLevel: 'silent',
  cacheDir: 'node_modules/.vite-gallery-catalog-test', server: { middlewareMode: true },
})
after(() => vite.close())
const { getGalleryCatalog } = await vite.ssrLoadModule('/src/lib/galleryCatalog.ts')
const { writeGalleryCategory } = await vite.ssrLoadModule('/src/lib/galleryCategory.ts')
const row = (id, fields = {}) => ({ id, title: '공연', category: null, is_visible: true, ...fields })

test('catalog counts hidden photos and scopes identical album names before title search and pagination', () => {
  const category = writeGalleryCategory('정기연주회', '제12회')
  const rows = Array.from({length: 54}, (_, i) => row(String(i), {
    category, title: i === 49 ? 'Night 공연' : '공연', is_visible: i !== 49,
  }))
  rows.splice(1, 0, row('other', { title: 'Night', category: writeGalleryCategory('교류', '제12회') }))
  const full = getGalleryCatalog(rows, '', '', '')
  assert.deepEqual(full.rows, rows)
  assert.deepEqual(full.parents.map(p => p.label), ['정기연주회 (54장)', '교류 (1장)'])
  assert.deepEqual(full.albums.map(a => a.label), ['정기연주회 / 제12회 (54장)', '교류 / 제12회 (1장)'])
  const key = full.albums[0].value
  const scoped = getGalleryCatalog(rows, '정기연주회', key, '  nIGht ')
  assert.deepEqual(scoped.rows.map(x => x.id), ['49'])
  assert.equal(scoped.rows[0].is_visible, false)
  assert.deepEqual(scoped.albums, [{ value: key, label: '제12회 (54장)' }])
  assert.deepEqual(getGalleryCatalog(rows, '교류', key, '').rows, [])
  assert.deepEqual(getGalleryCatalog(rows, '없음', '', '').rows, [])
  assert.deepEqual(getGalleryCatalog([], '', '', ''), { rows: [], parents: [], albums: [] })
})

test('named and concert filters survive moving their first image, stale keys never match all photos', () => {
  const named = writeGalleryCategory('교류 / 해외', '한여름 "합창"')
  const photos = [
    row('a', { category: named }), row('b', { related_concert_id: 'x' }),
    row('c', { category: named }), row('d', { related_concert_id: 'x', title: '피날레' }),
    row('e', { related_concert_id: 'y' }),
  ]
  const { albums } = getGalleryCatalog(photos, '', '', '')
  assert.equal(albums.length, 3)
  assert.equal(new Set(albums.map(a => a.label)).size, 3)
  for (const [index, expected] of [[0, 'c'], [1, 'd']]) {
    const key = albums[index].value
    const result = getGalleryCatalog(photos.slice(2), '', key, '')
    assert.deepEqual(result.rows.map(photo => photo.id), [expected])
    assert.deepEqual(getGalleryCatalog(photos.slice(4), '', key, '').rows, [])
  }
})

test('automatic albums merge only unambiguous title matches and disambiguate different dates', () => {
  const legacy = row('1', { title: '겨울수련회', category: 'archive', taken_at: '2025-01-01' })
  const added = row('2', { category: writeGalleryCategory('수련회', '겨울수련회') })
  const other = { ...legacy, id: '3', taken_at: '2026-01-01' }
  assert.equal(getGalleryCatalog([legacy, added], '수련회', '', '').albums.length, 1)
  const rows = [legacy, added, other]
  const { albums } = getGalleryCatalog(rows, '수련회', '', '')
  assert.equal(albums.length, 3)
  assert.match(albums[2].label, /2026-01-01/)
  assert.deepEqual(getGalleryCatalog(rows, '수련회', albums[2].value, '').rows, [other])
})
