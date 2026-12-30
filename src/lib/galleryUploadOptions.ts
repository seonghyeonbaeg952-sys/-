import { listRows } from './cms'
import { getGalleryAlbumDetails } from './galleryCategory'
import type { CmsResult, GalleryRow } from '../types/cms'

export type GalleryUploadOptions = {
  albums: Array<{ parent: string; album: string }>
  nextOrder: number
}

const pageSize = 100
const loadError = '갤러리 목록을 불러오지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.'

async function readGalleryPages(select: string, ascending: boolean): Promise<CmsResult<GalleryRow[]>> {
  const rows: GalleryRow[] = []
  try {
    // Include unpublished records. The order is shared by all gallery pages and filters.
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await listRows({
        table: 'gallery',
        select,
        order: { column: 'display_order', ascending },
        range: { offset, limit: pageSize },
      })
      if (error || !data) return { data: null, error: error || loadError }
      rows.push(...data)
      if (data.length < pageSize) return { data: rows, error: null }
    }
  } catch {
    return { data: null, error: loadError }
  }
}

export function loadGalleryRows() {
  return readGalleryPages('*', true)
}

export async function loadGalleryUploadOptions(): Promise<CmsResult<GalleryUploadOptions>> {
  const result = await readGalleryPages('title,category,display_order', false)
  if (!result.data) return result
  const albums = new Map<string, GalleryUploadOptions['albums'][number]>()
  const nextOrder = result.data.length ? result.data[0].display_order + 1 : 0
  for (const row of result.data) {
    const { parent, album } = getGalleryAlbumDetails(row)
    if (!album) continue
    albums.set(JSON.stringify([parent, album]), { parent, album })
  }
  return { data: { albums: Array.from(albums.values()), nextOrder }, error: null }
}
