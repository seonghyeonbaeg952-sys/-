import { getPhotoAlbums } from '../components/gallery/galleryViewModel'
import type { GalleryRow } from '../types/cms'
import { mapGalleryImage } from './publicData'

/** Use the public album grouping rules, but retain unpublished photos for admins. */
export function getGalleryCatalog(rows: GalleryRow[], parent: string, album: string, search: string) {
  const counts = new Map<string, number>()
  const scoped = rows.map(mapGalleryImage).filter(photo => {
    const name = photo.parent_category || photo.category
    counts.set(name, (counts.get(name) ?? 0) + 1)
    return !parent || name === parent
  })
  const parents = Array.from(counts, ([value, count]) => ({ value, label: `${value} (${count}장)` }))

  const groups = getPhotoAlbums(scoped)
  const labels = new Map<string, number>()
  const albums = groups.map(group => {
    const first = group.photos[0]
    const prefix = parent ? '' : `${first.parent_category || first.category} / `
    const name = prefix + group.title + (group.date ? ` · ${group.date}` : '')
    // Distinct linked concerts can have the same title and performance date.
    const sequence = (labels.get(name) ?? 0) + 1
    labels.set(name, sequence)
    const suffix = sequence > 1 ? ` #${sequence}` : ''
    return { value: group.groupKey, label: `${name}${suffix} (${group.photos.length}장)` }
  })

  const matches = album ? groups.find(group => group.groupKey === album)?.photos ?? [] : scoped
  const ids = new Set(matches.map(photo => photo.id))
  const query = search.trim().toLowerCase()
  const filtered = rows.filter(row =>
    ids.has(row.id) && (!query || (row.title ?? '').toLowerCase().includes(query)),
  )
  return { rows: filtered, parents, albums }
}
