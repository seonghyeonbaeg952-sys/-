import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { publicSearchOrigin, publicSearchPaths, type PublicSearchPath } from '../src/lib/publicSearch.ts'

// The initial document must stand on its own when the module graph cannot load.
// Keep this copy independent of private CMS data and time-sensitive announcements.
const siteName = '서울모테트청소년합창단'
const pages: Record<PublicSearchPath, { label: string; description: string; heading: string; body: string }> = {
  '/': {
    label: '홈',
    description: '서울모테트청소년합창단(Seoul Motet Youth Choir)은 2014년 서울에서 창단한 청소년 합창단입니다. 정기연주회와 국내외 공연 소식, 단원 모집과 입단 절차를 안내합니다.',
    heading: '연습과 무대',
    body: '청소년과 대학생이 정기 연습에서 발성과 악보 읽기를 배우고, 서로 다른 성부의 소리를 들으며 합창곡을 익힙니다. 서울모테트음악재단과 함께 교회음악과 클래식 합창곡을 무대에 올리고 국내외 연주자들과 교류합니다.',
  },
  '/spirit': {
    label: '합창단 정신',
    description: '서울모테트청소년합창단의 창단 배경과 합창교육 철학을 소개합니다. 서울모테트합창단에서 시작한 교회음악의 전통을 청소년 교육으로 이어갑니다.',
    heading: '연습에서 삶으로 이어지는 합창교육',
    body: '한 성부가 노래하는 동안 다른 성부는 그 선율을 듣고 자신의 첫 음을 준비합니다. 매주 함께 악보를 읽고 무대를 준비하며 자기 소리를 내는 법과 옆 사람의 소리에 귀 기울이는 법을 배웁니다.',
  },
  '/about': {
    label: '합창단 소개',
    description: '서울모테트청소년합창단은 2014년 서울모테트합창단 창단 25주년과 서울모테트음악재단 설립을 기념해 창단했습니다.',
    heading: '서울에서 시작한 합창단',
    body: '기독교 정신을 바탕으로 청소년과 대학생이 교회음악과 클래식 합창을 배웁니다. 지휘자와 반주자, 합창단의 연혁과 국내외 연주 활동을 소개합니다.',
  },
  '/concerts': {
    label: '공연·소식',
    description: '서울모테트청소년합창단의 정기연주회와 초청 공연 일정, 공연 장소, 프로그램과 예매 정보를 안내합니다.',
    heading: '공연 일정과 지난 연주',
    body: '공연명이나 장소로 연주회를 찾아보세요. 공연 상세에서 날짜와 시작 시간, 출연진과 연주곡을 확인할 수 있습니다. 예매가 진행 중인 공연은 안내된 예매처로 연결됩니다.',
  },
  '/notices': {
    label: '공지사항',
    description: '서울모테트청소년합창단의 단원 모집, 오디션, 연주회 안내와 공식 소식을 전합니다.',
    heading: '모집과 공연 안내',
    body: '공연을 찾는 관객과 입단을 준비하는 지원자·보호자를 위한 소식입니다. 공지 제목을 선택하면 자세한 안내와 관련 자료를 확인할 수 있습니다.',
  },
  '/gallery': {
    label: '갤러리',
    description: '서울모테트청소년합창단의 연습과 공연, 국내외 교류 활동을 사진과 영상으로 소개합니다.',
    heading: '무대와 연습실의 기록',
    body: '정기연주회 포스터와 공연 사진, 합창 영상을 모았습니다. 앨범을 선택하면 연주와 연습 현장을 차례로 살펴볼 수 있습니다.',
  },
  '/join': {
    label: '입단 안내',
    description: '서울모테트청소년합창단의 모집 대상, 정기 연습, 오디션과 입단지원서 작성 절차를 안내합니다.',
    heading: '지원 전 준비할 사항',
    body: '모집 대상과 연습 시간을 확인한 뒤 지원자와 보호자의 연락처, 학교와 학년, 지원할 성부를 준비해 주세요. 반명함판 사진은 필수이며, 추천서 없이도 지원할 수 있습니다.',
  },
  '/contact': {
    label: '후원·문의',
    description: '서울모테트청소년합창단의 정기 후원과 공연 의뢰, 입단 관련 문의 및 사무국으로 오시는 길을 안내합니다.',
    heading: '합창단 사무국',
    body: '후원은 악보와 교육 자료, 연습과 공연 준비에 쓰입니다. 공연을 의뢰하실 때는 희망 날짜와 장소를 함께 알려 주세요. 입단 대상과 절차는 입단 안내에서도 확인할 수 있습니다.',
  },
}

function replaceRequired(html: string, pattern: RegExp, value: string) {
  if (!pattern.test(html)) throw new Error(`Missing public document template: ${pattern}`)
  return html.replace(pattern, () => value)
}

export function publicDocument(template: string, path: PublicSearchPath) {
  const page = pages[path]
  const title = path === '/' ? siteName : `${page.label} | ${siteName}`
  const canonical = publicSearchOrigin + path
  const links = publicSearchPaths.map(route =>
    `<a href="${route}"${route === path ? ' aria-current="page"' : ''}>${pages[route].label}</a>`,
  ).join('\n')
  const content = `<div id="root">
    <main class="public-intro">
      <p>${path === '/' ? 'Seoul Motet Youth Choir' : siteName}</p>
      <h1>${path === '/' ? siteName : page.label}</h1>
      <p>${page.description}</p>
      <h2>${page.heading}</h2>
      <p>${page.body}</p>
      <nav aria-label="주요 메뉴">${links}</nav>
    </main>
    <div class="public-boot route-loading-screen route-loading-screen--public" role="status" aria-label="페이지를 준비하고 있습니다">
      <div class="route-loading-screen__content" aria-hidden="true">
        <div class="route-loading-screen__mark">SMYC</div>
        <div class="route-loading-screen__copy">
          <span class="route-loading-screen__spinner"></span>
        </div>
      </div>
    </div>
  </div>`
  let html = replaceRequired(template, /<title>[^<]*<\/title>/, `<title>${title}</title>
    <link rel="canonical" href="${canonical}" />
    <meta property="og:url" content="${canonical}" />`)
  html = replaceRequired(html, /<meta\s+name="description"[^>]*>/, `<meta name="description" content="${page.description}" />`)
  html = replaceRequired(html, /<meta\s+property="og:description"[^>]*>/, `<meta property="og:description" content="${page.description}" />`)
  html = replaceRequired(html, /<meta\s+property="og:title"[^>]*>/, `<meta property="og:title" content="${title}" />`)
  return replaceRequired(html, /<div id="root"><\/div>/, content)
}

export function publicSearchPages(): Plugin {
  return {
    name: 'smyc-public-search-pages',
    transformIndexHtml(html, context) {
      if (!context.server) return
      const pathname = context.originalUrl?.split('?')[0] ?? context.path
      const route = publicSearchPaths.find(path => path === pathname)
      return route && publicDocument(html, route)
    },
    async writeBundle({ dir }) {
      if (!dir) throw new Error('Missing web build directory')
      const template = await readFile(join(dir, 'index.html'), 'utf8')
      // Keep the unmodified React entry for non-public routes and the CMS.
      await writeFile(join(dir, 'app.html'), template)
      for (const path of publicSearchPaths) {
        const filename = path === '/' ? 'index.html' : path.slice(1) + '.html'
        await writeFile(join(dir, filename), publicDocument(template, path))
      }
    },
  }
}
