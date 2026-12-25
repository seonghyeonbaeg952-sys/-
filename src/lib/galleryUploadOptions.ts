import { listRows } from './cms'
import { getGalleryCollection, readGalleryCategory } from './galleryCategory'

export type GalleryUploadOptions = {
  albums: Array<{ parent: string; album: string }>
  nextOrder: number
}

const pageSize = 100
const legacyCategories = new Set(['archive', 'concert', 'event', 'practice'])
const loadError = '갤러리 목록을 불러오지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.'

export async function loadGalleryUploadOptions(): Promise<
  { data: GalleryUploadOptions; error: null } | { data: null; error: string }
> {
  const albums = new Map<string, GalleryUploadOptions['albums'][number]>()
  let nextOrder = 0
  try {
    // Include unpublished records. The order is shared by all gallery pages and filters.
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await listRows({
        table: 'gallery',
        select: 'title,category,display_order',
        order: { column: 'display_order', ascending: false },
        range: { offset, limit: pageSize },
      })
      if (error || !data) return { data: null, error: error || loadError }
      if (offset === 0 && data.length) nextOrder = data[0].display_order + 1

      for (const row of data) {
        const label = readGalleryCategory(row.category)
        const album = label.album && !legacyCategories.has(label.album) ? label.album : row.title?.trim()
        if (!album) continue
        const parent = getGalleryCollection(label.parent, label.album, row.title)
        albums.set(JSON.stringify([parent, album]), { parent, album })
      }
      if (data.length < pageSize) break
    }
    return { data: { albums: Array.from(albums.values()), nextOrder }, error: null }
  } catch {
    return { data: null, error: loadError }
  }
}
