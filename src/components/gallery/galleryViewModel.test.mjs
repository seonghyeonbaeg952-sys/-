import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import ts from 'typescript'

async function moduleUrl(path, imports = {}) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  let { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  for (const [specifier, url] of Object.entries(imports)) {
    outputText = outputText.replaceAll(`'${specifier}'`, `'${url}'`).replaceAll(`"${specifier}"`, `"${url}"`)
  }
  return `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`
}

const youtubeUrl = await moduleUrl('../../utils/youtube.ts')
const model = await import(await moduleUrl('./galleryViewModel.ts', { '../../utils/youtube': youtubeUrl }))
const { readGalleryCategory, writeGalleryCategory, getGalleryCollection } = await import(await moduleUrl('../../lib/galleryCategory.ts'))
const row = (id, changes = {}) => ({
  id, title: 'CMS 제목', category: 'concert', description: '', image_url: '/public-photo.jpg',
  image_alt: 'CMS 제목', display_order: 0, is_visible: true,
  created_at: '2026-09-01T00:00:00Z', updated_at: '2026-09-01T00:00:00Z', ...changes,
})

test('posters separate concert dates from announcements and use the same order in the viewer', () => {
  const posters = Object.freeze([
    row('notice'),
    row('earlier', { concert_date: '2019-08-31' }),
    row('hidden', { is_visible: false }),
    row('linked', { concert_id: 'concert' }),
    row('latest', { concert_date: '2026-12-21' }),
    row('notice-two'),
  ])
  const view = model.getGalleryView({ images: [], videos: [], posters }, 'all')
  assert.deepEqual(view.posterSections.map(group => group.kind), ['concerts', 'notices'])
  assert.deepEqual(view.posters.map(item => item.id), ['latest', 'earlier', 'linked', 'notice', 'notice-two'])
  assert.equal(model.getAdjacentMediaId(view.posters, 'latest', 'next'), 'earlier')
  assert.deepEqual(model.getPosterSections([row('notice')]).map(group => group.kind), ['notices'])
  assert.deepEqual(model.getPosterSections([]), [])
})

test('public gallery keeps CMS order and excludes hidden media and hidden-only categories', () => {
  const data = {
    images: Object.freeze([row('second', { display_order: 2 }), row('first'), row('hidden', { is_visible: false, category: 'practice' })]),
    videos: [row('video'), row('hidden-video', { is_visible: false })],
    posters: [row('poster'), row('hidden-poster', { is_visible: false })],
  }
  const view = model.getGalleryView(data, 'all')
  assert.deepEqual(view.images.map(n => n.id), ['second', 'first'])
  assert.deepEqual(view.categories, [{ value: 'concert', label: '공연' }])
  assert.deepEqual(view.videos.map(n => n.id), ['video'])
  assert.deepEqual(view.posters.map(n => n.id), ['poster'])
  assert.equal(data.images.length, 3)
})

test('a category restricts the sequence; unknown and empty categories never fabricate content', () => {
  const data = { images: [row('c'), row('p', { category: 'practice' })], videos: [], posters: [] }
  assert.deepEqual(model.getGalleryView(data, 'practice').images.map(n => n.id), ['p'])
  assert.deepEqual(model.getGalleryView(data, 'missing').images, [])
  assert.deepEqual(model.getGalleryView({ images: [], videos: [], posters: [] }, 'all').images, [])
  assert.equal(model.getGalleryCategoryLabel('constructor'), 'constructor')
  assert.equal(model.getGalleryCategoryLabel(''), '아카이브')
})

test('invalid tabs fall back safely and deep links retain the category and selected ID', () => {
  assert.deepEqual(model.readGalleryLocation(new URLSearchParams('tab=posters&category=practice&media=p-1')),
    { tab: 'posters', category: 'practice', mediaId: 'p-1' })
  assert.deepEqual(model.readGalleryLocation(new URLSearchParams('tab=unknown&category=%20')),
    { tab: 'photos', category: 'all', mediaId: null })
})

test('tab/filter changes close the viewer without losing unrelated URL state or the photo category', () => {
  const input = new URLSearchParams('tab=photos&category=practice&media=a&utm_source=choir')
  const changed = model.updateGallerySearch(input, { tab: 'videos', mediaId: null })
  assert.equal(changed.toString(), 'tab=videos&category=practice&utm_source=choir')
  assert.equal(model.updateGallerySearch(changed, { tab: 'photos' }).get('category'), 'practice')
  assert.equal(model.updateGallerySearch(input, { category: 'all', mediaId: null }).toString(), 'tab=photos&utm_source=choir')
  assert.equal(input.get('media'), 'a')
})

test('opening and stepping a viewer does not change its category', () => {
  const input = new URLSearchParams('tab=photos&category=practice')
  assert.equal(model.updateGallerySearch(input, { mediaId: 'a/b' }).toString(), 'tab=photos&category=practice&media=a%2Fb')
})

test('previous/next follows item IDs after reorder, wraps, and never substitutes a stale ID', () => {
  const items = [row('c'), row('a'), row('b')]
  assert.equal(model.getAdjacentMediaId(items, 'a', 'next'), 'b')
  assert.equal(model.getAdjacentMediaId(items, 'c', 'previous'), 'b')
  assert.equal(model.getAdjacentMediaId(items, 'b', 'next'), 'c')
  assert.equal(model.getAdjacentMediaId(items, 'deleted', 'next'), null)
  assert.equal(model.getAdjacentMediaId([], 'a', 'next'), null)
  assert.equal(model.getAdjacentMediaId([row('a')], 'a', 'next'), null)
})

test('valid YouTube sources use fixed HTTPS origins and preserve a valid start time', () => {
  assert.deepEqual(model.getGalleryVideoLinks('https://www.youtube.com/watch?v=0_FLA_oV9_I&t=553s'), {
    embed: 'https://www.youtube-nocookie.com/embed/0_FLA_oV9_I?start=553',
    external: 'https://www.youtube.com/watch?v=0_FLA_oV9_I&t=553s',
  })
  assert.equal(model.getGalleryVideoLinks('0_FLA_oV9_I').embed, 'https://www.youtube-nocookie.com/embed/0_FLA_oV9_I')
  assert.equal(model.getGalleryVideoLinks('https://youtu.be/0_FLA_oV9_I?t=1m2s').embed, 'https://www.youtube-nocookie.com/embed/0_FLA_oV9_I?start=62')
})

test('untrusted hosts, protocols, credentials, malformed IDs and empty videos do not create links', () => {
  for (const value of ['', 'https://evil.example/watch?v=0_FLA_oV9_I', 'javascript://youtube.com/watch?v=0_FLA_oV9_I',
    'https://user:pass@youtube.com/watch?v=0_FLA_oV9_I', 'https://youtu.be/short',
    'https://www.youtube.com/watch?v=bad%22%3E%3Cscript%3E']) {
    assert.equal(model.getGalleryVideoLinks(value), null, value)
  }
  assert.equal(model.getGalleryVideoLinks('https://youtu.be/0_FLA_oV9_I?t=-15').embed, 'https://www.youtube-nocookie.com/embed/0_FLA_oV9_I')
})

test('albums gather interleaved photos without reordering the CMS records or joining unrelated dates', () => {
  const photos = Object.freeze([
    row('a'), row('b', { title: ' CMS 제목 ' }),
    row('c', { category: 'practice' }), row('d', { taken_at: '2026-10-21' }),
    row('e'), row('f'), row('g', { title: ' ' }), row('h', { title: ' ' }),
  ])
  const albums = model.getPhotoAlbums(photos)
  assert.deepEqual(albums.map(album => album.photos.map(item => item.id)), [['a', 'b', 'e', 'f'], ['c'], ['d'], ['g'], ['h']])
  assert.deepEqual(model.getPhotoAlbums([]), [])
  assert.deepEqual(photos.map(photo => photo.id), ['a','b','c','d','e','f','g','h'])
})

test('an explicit album or a linked concert groups different captions, excluding hidden entries', () => {
  const images = [
    row('a', { album_name: '초청 공연', title: '리허설' }),
    row('b', { concert_id: 'event-1' }),
    row('c', { album_name: '초청 공연', title: '피날레' }),
    row('d', { concert_id: 'event-1', title: '커튼콜' }),
    row('e', { album_name: '초청 공연', is_visible: false }),
  ]
  const data = { images, videos: [], posters: [] }
  const { albums } = model.getGalleryView(data, 'all')
  assert.deepEqual(albums.map(album => album.photos.map(item => item.id)), [['a','c'],['b','d']])
  assert.equal(albums[0].title, '초청 공연')
  assert.deepEqual(model.getGalleryView(data, albums[0].value).images, [images[0], images[2]])
  assert.deepEqual(model.getGalleryView(data, 'album:e').images, [])
})

test('show every photo up to five and count the final tile only when more photos follow', () => {
  for (const [count, remaining] of [[1,0],[2,0],[3,0],[4,0],[5,0],[6,2],[7,3],[11,7]]) {
    const images = Array.from({length: count}, (_, n) => row(String(n)))
    const [album] = model.getPhotoAlbums(images)
    assert.deepEqual(album.previews, images.slice(0, 5))
    assert.equal(album.remaining, remaining)
    assert.equal(model.albumEntryId(album, images.at(-1).id), String(Math.min(count, 5) - 1))
    assert.equal(model.albumEntryId(album, '0'), '0')
  }
})

test('adding a batch to a unique legacy album keeps its existing photos and never joins unrelated dates', () => {
  const old = row('original', { title: '겨울수련회', category: 'archive', parent_category: '수련회' })
  const added = row('new', { album_name: old.title, category: 'archive', parent_category: '수련회' })
  const albums = model.getPhotoAlbums([old, added, { ...added, id: 'other', parent_category: '해외 활동' }])
  assert.deepEqual(albums.map(album => album.photos.map(item => item.id)), [['original', 'new'], ['other']])
  assert.equal(model.getPhotoAlbums([old, { ...old, id: 'older', taken_at: '2025-01-01' }, added]).length, 3)
})

test('legacy albums keep their label and can be classified without updating the row', () => {
  assert.deepEqual(readGalleryCategory('제12회 정기연주회'), { parent: '', album: '제12회 정기연주회' })
  assert.equal(getGalleryCollection('', '제12회 정기연주회', '합창'), '정기연주회')
  assert.equal(getGalleryCollection('', '', '2026 겨울수련회'), '수련회')
  assert.equal(getGalleryCollection('', '', '2025유럽비전투어'), '비전투어')
  assert.equal(getGalleryCollection('기획 공연', '제12회 정기연주회', '합창'), '기획 공연')
  assert.equal(writeGalleryCategory('', '초청공연'), '초청공연')
  assert.equal(writeGalleryCategory('', ' '), null)
  assert.deepEqual(readGalleryCategory(writeGalleryCategory(' 초청 / 교류 ', '달빛 "합창"')), { parent: '초청 / 교류', album: '달빛 "합창"' })
  assert.deepEqual(readGalleryCategory('{옛 이름}'), { parent: '', album: '{옛 이름}' })
})

test('a collection shows separate editions and hides private-only collections and unrelated photos', () => {
  const images = [
    row('12a', { parent_category: '정기연주회', album_name: '제12회' }),
    row('tour', { parent_category: '해외 공연', album_name: '제12회' }),
    row('11', { parent_category: '정기연주회', album_name: '제11회' }),
    row('12b', { parent_category: '정기연주회', album_name: '제12회' }),
    row('hidden', { parent_category: '기타', is_visible: false }),
  ]
  const data = { images, videos: [row('clip')], posters: [row('poster')] }
  assert.equal(model.getGalleryView(data, 'all').albums.length, 3)
  const view = model.getGalleryView(data, 'all', '정기연주회')
  assert.deepEqual(view.collections, ['정기연주회', '해외 공연'])
  assert.deepEqual(view.albums.map(a => a.photos.map(p => p.id)), [['12a','12b'], ['11']])
  assert.equal(view.videos.length, 1)
  assert.equal(view.posters.length, 1)
  assert.deepEqual(model.getGalleryView(data, 'album:tour', '정기연주회').images, [])
  assert.deepEqual(model.getGalleryView(data, 'all', '기타').images, [])
})

test('changing the collection resets the previous album and photo while keeping language and tab', () => {
  const original = new URLSearchParams('lang=en&tab=photos&category=album:12a&media=12b')
  const next = model.updateGallerySearch(original, { collection: '정기연주회' })
  assert.deepEqual(model.readGalleryLocation(next), { tab: 'photos', category: 'all', collection: '정기연주회', mediaId: null })
  assert.equal(model.updateGallerySearch(next, { collection: '' }).toString(), 'lang=en&tab=photos')
})

test('CMS translation keeps title-only photos with their named album and its shared URL', () => {
  const legacy = row('old', { parent_category: '수련회', category: 'archive', album_source_title: '2026 겨울수련회', title: 'Winter Retreat 2026' })
  const recent = row('new', { ...legacy, id: 'new', album_name: '2026 겨울수련회', title: '2026 Winter Retreat' })
  const photos = [legacy, recent]
  const params = new URLSearchParams('lang=en&collection=수련회&category=album:old&media=new')
  const { category, collection, mediaId } = model.readGalleryLocation(params)
  const view = model.getGalleryView({ images: photos, videos: [], posters: [] }, category, collection)
  assert.equal(view.allAlbums.length, 1)
  assert.equal(view.albums[0].title, legacy.title)
  assert.deepEqual(view.images, photos)
  assert.equal(model.getAdjacentMediaId(view.images, mediaId, 'previous'), legacy.id)
})

test('an English album heading uses its translated CMS title without merging distinct Korean albums', () => {
  const first = row('a', { album_name: '제2회 정기연주회', album_source_title: '제2회 정기연주회', title: 'Second Annual Concert' })
  const second = row('b', { album_name: '다른 공연', album_source_title: '다른 공연', title: first.title })
  const groups = model.getPhotoAlbums([first, second])
  assert.deepEqual(groups.map(group => group.title), [first.title, second.title])
  assert.deepEqual(groups.map(group => group.value), ['album:a', 'album:b'])
  const caption = row('c', { album_name: '2025 Tour', album_source_title: '무대 인사', title: 'Curtain call' })
  assert.equal(model.getPhotoAlbums([caption])[0].title, '2025 Tour')
})

test('legacy English collection URLs still resolve, without overriding exact or ambiguous CMS values', () => {
  const data = { images: [row('a', { parent_category: '수련회' })], videos: [], posters: [] }
  const english = () => 'Retreats'
  assert.equal(model.getGalleryView(data, 'all', 'Retreats', english).collection, '수련회')
  data.images.push(row('b', { parent_category: '수련 활동' }))
  assert.deepEqual(model.getGalleryView(data, 'all', 'Retreats', english).images, [])
  data.images.push(row('c', { parent_category: 'Retreats' }))
  assert.deepEqual(model.getGalleryView(data, 'all', 'Retreats', english).images.map(p => p.id), ['c'])
})
