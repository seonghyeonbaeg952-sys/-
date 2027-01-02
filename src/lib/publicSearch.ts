export const publicSearchOrigin = 'https://seoulmotetyouthchoir.com'
export const choirName = { ko: '서울모테트청소년합창단', en: 'Seoul Motet Youth Choir' } as const

// Give each channel the identity from the public CMS, without share tracking
// parameters. The @id joins this data to the MusicGroup in the initial HTML.
export function choirChannelData(youtubeUrl: string, instagramUrl: string) {
  const sameAs: string[] = []
  for (const [address, domain] of [[youtubeUrl, 'youtube.com'], [instagramUrl, 'instagram.com']]) {
    let url: URL
    try {
      url = new URL(address)
    } catch {
      continue
    }
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        ![domain, 'www.' + domain, 'm.' + domain].includes(url.hostname) || url.pathname === '/') continue
    sameAs.push(url.origin + url.pathname)
  }
  if (!sameAs.length) return undefined
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': publicSearchOrigin + '/#choir',
    name: choirName.ko,
    alternateName: choirName.en,
    url: publicSearchOrigin + '/',
    sameAs,
  }
}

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
