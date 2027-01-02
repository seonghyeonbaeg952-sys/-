import type { PublicGalleryData } from '../../lib/publicData'
import { extractYouTubeId, getYouTubeEmbedUrl } from '../../utils/youtube'

export type GalleryTab = 'photos' | 'videos' | 'posters'
export type GalleryLocation = { tab: GalleryTab; category: string; collection?: string; mediaId: string | null }

const categoryLabels: Record<string, string> = {
  archive: '아카이브', concert: '공연', event: '행사', practice: '연습',
}

export function getGalleryCategoryLabel(category: string) {
  const value = category.trim()
  return Object.hasOwn(categoryLabels, value) ? categoryLabels[value] : value || '아카이브'
}

type Poster = PublicGalleryData['posters'][number]

/** Dates and concert links are shared across languages, unlike the poster titles. */
export function getPosterSections(posters: readonly Poster[]) {
  const concerts: Poster[] = []
  const notices: Poster[] = []
  for (const poster of posters) {
    if (!poster.is_visible) continue
    if (poster.concert_date || poster.concert_id) concerts.push(poster)
    else notices.push(poster)
  }
  concerts.sort((a, b) => (b.concert_date ?? '').localeCompare(a.concert_date ?? ''))
  return [
    { kind: 'concerts', posters: concerts },
    { kind: 'notices', posters: notices },
  ].filter(section => section.posters.length > 0)
}

export function getGalleryView(data: PublicGalleryData, category: string, collection = '', legacyLabel?: (source: string) => string) {
  // Defense in depth; server queries and RLS remain the source of public access.
  const allImages = data.images.filter(item => item.is_visible)
  const collections = Array.from(new Set(allImages.map(item => item.parent_category).filter((value): value is string => Boolean(value))))
  // Earlier English pages wrote the translated label into the shared URL.
  // Prefer exact CMS keys and never guess between two matching translations.
  if (collection && legacyLabel && !collections.includes(collection)) {
    const matches = collections.filter(name => legacyLabel(name) === collection)
    if (matches.length === 1) collection = matches[0]
  }
  const collectionImages = collection ? allImages.filter(item => item.parent_category === collection) : allImages
  const allAlbums = getPhotoAlbums(collectionImages)
  const posterSections = getPosterSections(data.posters)
  const albums = category === 'all' ? allAlbums
    : category.startsWith('album:') ? allAlbums.filter(album => album.value === category)
    : getPhotoAlbums(collectionImages.filter(item => item.category === category))
  return {
    allImages,
    collection,
    collections,
    allAlbums,
    albums,
    images: category.startsWith('album:')
      ? albums[0]?.photos ?? []
      : collectionImages.filter(item => category === 'all' || item.category === category),
    categories: Array.from(new Set(collectionImages.map(item => item.category)))
      .map(value => ({ value, label: getGalleryCategoryLabel(value) })),
    videos: data.videos.filter(item => item.is_visible),
    posterSections,
    posters: posterSections.flatMap(section => section.posters),
  }
}

type Photo = PublicGalleryData['images'][number]
const collageSize = 5

function namedAlbumKey(photo: Photo, name: string) {
  return JSON.stringify([photo.parent_category || photo.category, 'album', name])
}

function sourceTitle(photo: Photo) {
  return (photo.album_source_title ?? photo.title).trim()
}

function photoAlbumKey(photo: Photo) {
  const title = sourceTitle(photo)
  const scope = [photo.parent_category, photo.category]
  if (photo.album_name) return namedAlbumKey(photo, photo.album_name)
  if (photo.concert_id) return JSON.stringify([...scope, 'concert', photo.concert_id])
  if (title) return JSON.stringify([...scope, 'title', title, photo.taken_at || null])
  return JSON.stringify(['single', photo.id])
}

/** Preserve first appearance and photo order, even if different uploads are interleaved. */
export function getPhotoAlbums(images: readonly Photo[]) {
  // An older, title-only album can be selected in the uploader. Match it to
  // the new named album only if the name identifies a single legacy group.
  const named = new Set(images.filter(photo => photo.album_name).map(photoAlbumKey))
  const aliases = new Map<string, string | null>()
  for (const photo of images) {
    if (photo.album_name || !sourceTitle(photo)) continue
    const name = namedAlbumKey(photo, sourceTitle(photo))
    if (!named.has(name)) continue
    const legacy = photoAlbumKey(photo)
    aliases.set(name, aliases.has(name) && aliases.get(name) !== legacy ? null : legacy)
  }
  const groups = new Map<string, Photo[]>()
  for (const photo of images) {
    const rawKey = photoAlbumKey(photo)
    const key = aliases.get(rawKey) ?? rawKey
    const group = groups.get(key)
    if (group) group.push(photo)
    else groups.set(key, [photo])
  }
  return Array.from(groups, ([groupKey, photos]) => {
    const first = photos[0]
    // The CMS translates individual titles, not grouping metadata. Only use
    // a translated title as the heading if its original names the album.
    const original = first.album_name || sourceTitle(first)
    const localized = photos.find(photo => sourceTitle(photo) === original && photo.title.trim() !== original)
    const previews = photos.slice(0, collageSize)
    return {
      // CMS filters identify the group even if the first photo is moved.
      groupKey,
      value: `album:${first.id}`,
      title: localized?.title.trim() || original || getGalleryCategoryLabel(first.category),
      date: photos.every(photo => photo.taken_at === first.taken_at) ? first.taken_at : undefined,
      photos,
      previews,
      // Only shade a tile when there are photos beyond the preview. Count that tile too.
      remaining: photos.length > previews.length ? photos.length - previews.length + 1 : 0,
    }
  })
}

export type PhotoAlbum = ReturnType<typeof getPhotoAlbums>[number]

export function albumEntryId(album: PhotoAlbum, id: string) {
  return album.previews.some(photo => photo.id === id) ? id : album.previews[album.previews.length - 1].id
}

export function readGalleryLocation(params: URLSearchParams): GalleryLocation {
  const tab = params.get('tab')
  const collection = params.get('collection')?.trim()
  return {
    ...(collection ? { collection } : {}),
    tab: tab === 'videos' || tab === 'posters' ? tab : 'photos',
    category: params.get('category')?.trim() || 'all',
    mediaId: params.get('media')?.trim() || null,
  }
}

export function updateGallerySearch(params: URLSearchParams, patch: Partial<GalleryLocation>) {
  const next = new URLSearchParams(params)
  if (patch.tab !== undefined) next.set('tab', patch.tab)
  if (patch.collection !== undefined) {
    if (patch.collection) next.set('collection', patch.collection)
    else next.delete('collection')
    next.delete('category')
    next.delete('media')
  }
  if (patch.category !== undefined) {
    if (patch.category === 'all') next.delete('category')
    else next.set('category', patch.category)
  }
  if (patch.mediaId !== undefined) {
    if (patch.mediaId === null) next.delete('media')
    else next.set('media', patch.mediaId)
  }
  return next
}

export function getAdjacentMediaId(
  items: readonly { id: string }[],
  selectedId: string,
  direction: 'next' | 'previous',
) {
  if (items.length < 2) return null
  const index = items.findIndex(item => item.id === selectedId)
  if (index < 0) return null
  return items[(index + (direction === 'next' ? 1 : -1) + items.length) % items.length].id
}

function getStartSeconds(value: string | null) {
  if (!value) return 0
  if (/^\d{1,6}s?$/.test(value)) return Number.parseInt(value, 10)
  const parts = /^(?:(\d{1,6})h)?(?:(\d{1,6})m)?(?:(\d{1,6})s)?$/.exec(value)
  if (!parts) return 0
  return Number(parts[1] || 0) * 3600 + Number(parts[2] || 0) * 60 + Number(parts[3] || 0)
}

export function getGalleryVideoLinks(value: string) {
  const source = value.trim()
  const id = extractYouTubeId(source)
  if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) return null
  let start = 0
  if (source !== id) {
    try {
      const url = new URL(source)
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null
      start = getStartSeconds(url.searchParams.get('t') ?? url.searchParams.get('start'))
    } catch {
      return null
    }
  }
  return {
    embed: `${getYouTubeEmbedUrl(id)}${start ? `?start=${start}` : ''}`,
    external: `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ''}`,
  }
}
