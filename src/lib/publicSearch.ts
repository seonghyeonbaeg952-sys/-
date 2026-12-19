export const publicSearchOrigin = 'https://seoulmotetyouthchoir.com'

// Only stable, public Korean landing pages belong in the search index.
export const publicSearchPaths = [
  '/', '/spirit', '/about', '/concerts', '/notices', '/gallery', '/join', '/contact',
] as const

export type PublicSearchPath = typeof publicSearchPaths[number]

export function isPublicSearchPage(pathname: string, search: string) {
  return !search && publicSearchPaths.some(path => path === pathname)
}
