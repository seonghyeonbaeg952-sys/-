import { next } from '@vercel/functions'
import deployment from './vercel.json' with { type: 'json' }

const publicSearchOrigin = 'https://seoulmotetyouthchoir.com'

const limitedSearchPreview = 'index, follow, noimageindex, max-image-preview: none, max-video-preview: 0'

export default function searchIndexingProxy(request: Request) {
  const url = new URL(request.url)
  const isPageFetch = request.method === 'GET' || request.method === 'HEAD'
  const allowsIndexing = isPageFetch && url.origin === publicSearchOrigin &&
    (!url.search && deployment.proxy.matcher.includes(url.pathname))

  // Use the same response for browsers, URL inspectors and search engines.
  // Static HTML supplies each canonical URL. Vercel keeps the route's font hints.
  return next({
    headers: {
      'X-Robots-Tag': allowsIndexing ? limitedSearchPreview : 'noindex',
      'Cache-Control': 'private, no-store',
    },
  })
}
