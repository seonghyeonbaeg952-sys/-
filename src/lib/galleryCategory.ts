const legacyCategories = new Set(['archive', 'concert', 'event', 'practice'])

// Keep existing album labels readable without rewriting legacy gallery rows.
// Only an explicit parent needs structured data in the existing text field.
export function readGalleryCategory(value: string | null | undefined) {
  const text = value?.trim() ?? ''
  if (text.startsWith('{')) {
    try {
      const data = JSON.parse(text)
      if (typeof data?.collection === 'string' && typeof data.album === 'string') {
        return { parent: data.collection.trim(), album: data.album.trim() }
      }
    } catch {
      // A legacy album name may itself contain braces.
    }
  }
  return { parent: '', album: text }
}

export function writeGalleryCategory(parent: string, album: string) {
  const collection = parent.trim()
  const name = album.trim()
  if (!collection && !name.startsWith('{')) return name || null
  return JSON.stringify({ collection, album: name })
}

export function getGalleryCollection(parent: string, album: string, title: string | null | undefined) {
  if (parent.trim()) return parent.trim()
  const label = album && !legacyCategories.has(album) ? album : title || ''
  if (/정기\s*연주회|annual concert/i.test(label)) return '정기연주회'
  if (/비전\s*투어|vision tour/i.test(label)) return '비전투어'
  if (/수련회|retreat/i.test(label)) return '수련회'
  if (album === 'concert') return '공연'
  if (album === 'practice') return '연습'
  if (album === 'event') return '행사'
  return '합창단 활동'
}

export function getGalleryAlbumDetails(row: { category: string | null; title: string | null }) {
  const label = readGalleryCategory(row.category)
  const automatic = !label.album || (!label.parent && legacyCategories.has(label.album))
  return {
    parent: getGalleryCollection(label.parent, label.album, row.title),
    album: automatic ? row.title?.trim() || '' : label.album,
    automatic,
  }
}
