export const publicSearchOrigin = 'https://seoulmotetyouthchoir.com'

// The initial HTML and the live home page must describe the same site.
export const homeSearchDescription = '서울모테트청소년합창단 공식 홈페이지입니다. 정기연주회 일정과 국내외 공연 소식, 단원 모집 및 입단 절차를 확인하세요.'

// Only stable, public Korean landing pages belong in the search index.
export const publicSearchPaths = [
  '/', '/spirit', '/about', '/concerts', '/notices', '/gallery', '/join', '/contact',
] as const

export type PublicSearchPath = typeof publicSearchPaths[number]

export function isPublicSearchPage(pathname: string, search: string) {
  return !search && publicSearchPaths.some(path => path === pathname)
}
