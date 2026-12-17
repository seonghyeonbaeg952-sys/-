import type { GalleryTab } from '../gallery/galleryViewModel'

export type ShareTarget =
  | { type: 'concerts' | 'notices'; id: string }
  | { type: 'gallery'; tab: GalleryTab; id: string }

// Construct the public route from the published record. Search, editor and
// tracking parameters from the visitor's address bar must never travel with it.
export function publicShareUrl(target: ShareTarget, origin: string, english: boolean) {
  const url = new URL(origin)
  if (!['https:', 'http:'].includes(url.protocol) || !target.id.trim() || ['.', '..'].includes(target.id)) {
    throw new Error('Invalid share destination')
  }
  const link = new URL('/' + target.type, url.origin)
  if (target.type === 'gallery') {
    link.searchParams.set('tab', target.tab)
    link.searchParams.set('media', target.id)
  } else {
    link.pathname += '/' + encodeURIComponent(target.id)
  }
  if (english) link.searchParams.set('lang', 'en')
  return link.href
}
