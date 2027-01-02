import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const indexable = ['/', '/spirit', '/about', '/concerts', '/notices', '/gallery', '/join', '/contact']
const origin = 'https://seoulmotetyouthchoir.com'
const configPath = fileURLToPath(new URL('../../vercel.json', import.meta.url))

test('explicit Vite build settings target the existing SPA output', () => {
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  assert.equal(config.framework, 'vite')
  assert.equal(config.buildCommand, 'pnpm build')
  assert.equal(config.outputDirectory, 'dist')
})

test('pinned runtime and frozen installer use one supported package manager version', () => {
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  assert.equal(manifest.engines?.node, '24.x')
  assert.equal(manifest.packageManager, 'pnpm@10.32.1')
  assert.equal(config.installCommand, 'npx --yes pnpm@10.32.1 install --frozen-lockfile')
})

test('only main triggers automatic deployment after production release approval', () => {
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  assert.equal(config.git?.deploymentEnabled?.main, true)
  assert.equal(config.git?.deploymentEnabled?.['**'], false)
})

test('public documents take precedence over the shell for deep links', () => {
  const { rewrites } = JSON.parse(readFileSync(configPath, 'utf8'))
  const destination = path => rewrites.find(rule => new RegExp('^' + rule.source + '$').test(path))?.destination
  for (const path of indexable.slice(1)) assert.equal(destination(path), path + '.html')
  for (const path of ['/sample/spirit', '/admin/login', '/notices/abc', '/concerts/abc', '/privacy', '/unknown']) {
    assert.equal(destination(path), '/app.html', path)
  }
})

function headersFor(path) {
  const url = new URL(path, 'https://example.test')
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  return Object.fromEntries((config.headers ?? []).filter(rule =>
    new RegExp('^' + rule.source + '$').test(url.pathname) &&
    (rule.has ?? []).every(({ type, key }) => type === 'query' && url.searchParams.has(key)) &&
    !(rule.missing ?? []).some(({ type, key }) => type === 'query' && url.searchParams.has(key)),
  ).flatMap(rule => rule.headers.map(({ key, value }) => [key.toLowerCase(), value])))
}

test('all user agents get the same indexable response only on canonical public pages', async () => {
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  assert.deepEqual(config.proxy, { entrypoint: 'search-indexing-proxy.ts', matcher: indexable })
  const { default: proxy } = await import('../../search-indexing-proxy.ts')
  const request = (url, agent, method = 'GET') => proxy(new Request(url, { method, headers: { 'User-Agent': agent } }))
  for (const path of indexable) {
    assert.equal(headersFor(path)['x-robots-tag'], undefined, path)
    for (const agent of ['Mozilla/5.0', 'Googlebot/2.1', 'Google-InspectionTool/1.0', 'Yeti', 'Yeti/1.1', 'Daum/4.1', 'bingbot/2.0', '']) {
      for (const method of ['GET', 'HEAD']) {
        const response = request(origin + path, agent, method)
        assert.equal(response.headers.get('X-Robots-Tag'), 'index, follow, noimageindex, max-image-preview: none, max-video-preview: 0')
        assert.doesNotMatch(response.headers.get('Vary') ?? '', /User-Agent/i)
      }
    }
    assert.equal(request(origin + path, 'Yeti', 'POST').headers.get('X-Robots-Tag'), 'noindex')
    for (const url of [origin + path + '?section=members', origin + path + '?section=contact#application',
      origin + path + '?lang=en', origin + path + '?site-editor-preview=1', origin + path + '?motionBenchmark=1',
      'https://motet-homepage.vercel.app' + path, 'http://seoulmotetyouthchoir.com' + path]) {
      assert.equal(request(url, 'Googlebot/2.1').headers.get('X-Robots-Tag'), 'noindex', url)
    }
  }
  for (const path of ['/about/', '/sample', '/admin', '/admin/login', '/sample/about', '/join.html', '/app.html',
    '/index.html', '/privacy', '/concerts/missing', '/notices/item', '/images/brand/smyc-symbol-vector.svg', '/videos/example.mp4']) {
    assert.equal(headersFor(path)['x-robots-tag'], 'noindex', path)
    assert.equal(request(origin + path, 'Yeti/1.1').headers.get('X-Robots-Tag'), 'noindex')
  }
})

test('the sitemap and public HTML expose the same eight landing pages without JavaScript', async () => {
  const robots = readFileSync(new URL('../../public/robots.txt', import.meta.url), 'utf8').replaceAll('\r\n', '\n')
  assert.match(robots, /^User-agent: \*\nDisallow:\n/m)
  assert.deepEqual(robots.match(/^Sitemap: .+$/gm), ['Sitemap: https://seoulmotetyouthchoir.com/sitemap.xml'])
  const sitemap = readFileSync(new URL('../../public/sitemap.xml', import.meta.url), 'utf8')
  assert.match(sitemap, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/)
  assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url), indexable.map(path => origin + path))
  const { publicDocument } = await import('../../scripts/publicSearchPages.ts')
  const template = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
  const titles = new Set()
  const descriptions = new Set()
  for (const path of indexable) {
    const html = publicDocument(template, path)
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1]
    const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1]
    assert.ok(title?.includes('서울모테트청소년합창단'))
    assert.ok(description?.includes('서울모테트청소년합창단'))
    assert.ok(description.length <= 80, path + ' should fit Naver’s 80-character recommendation')
    assert.ok(html.includes('<meta property="og:description" content="' + description + '" />'))
    titles.add(title)
    descriptions.add(description)
    assert.equal(html.match(/rel="canonical"/g)?.length, 1)
    assert.ok(html.includes('<link rel="canonical" href="' + origin + path + '"'))
    assert.ok(html.includes('<meta property="og:url" content="' + origin + path + '"'))
    assert.match(html, /<div id="root">\s*<main[^>]*>[\s\S]+<h1>[^<]+<\/h1>/)
    assert.match(html, /<\/main>\s*<div class="public-boot route-loading-screen route-loading-screen--public" role="status"/)
    assert.deepEqual([...html.matchAll(/<a href="([^"]+)"/g)].map(([, href]) => href), indexable)
    assert.doesNotMatch(html, /<form|section=members|section=contact|\/admin\b/)
  }
  assert.equal(titles.size, indexable.length)
  assert.equal(descriptions.size, indexable.length)
})

test('the CMS associates verified channel domains with the same choir without share codes', async () => {
  const { choirChannelData } = await import('./publicSearch.ts')
  const data = choirChannelData('https://www.youtube.com/@example?si=test', 'https://www.instagram.com/example/?igsh=test')
  assert.equal(data['@type'], 'Organization')
  assert.equal(data['@id'], origin + '/#choir')
  assert.equal(data.url, origin + '/')
  assert.equal(data.name, '서울모테트청소년합창단')
  assert.deepEqual(data.sameAs, ['https://www.youtube.com/@example', 'https://www.instagram.com/example/'])
  assert.equal(choirChannelData('https://youtube.com.example.org/name', 'not a URL'), undefined)
  assert.deepEqual(choirChannelData('', 'https://instagram.com/choir').sameAs, ['https://instagram.com/choir'])
})

test('the initial HTML identifies the official website and its publisher to search engines', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
  const origin = 'https://seoulmotetyouthchoir.com/'
  const siteName = '서울모테트청소년합창단'
  const [structuredData] = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map(([, json]) => JSON.parse(json))
  const website = structuredData['@graph']?.find(node => node['@type'] === 'WebSite')
  const publisher = structuredData['@graph']?.find(node => node['@type'] === 'MusicGroup')

  assert.ok(website, 'The website identity must be available before JavaScript runs')
  assert.equal(website.name, siteName)
  assert.equal(website.alternateName, 'Seoul Motet Youth Choir')
  assert.equal(website.url, origin)
  assert.equal(publisher?.name, siteName)
  assert.equal(website.publisher['@id'], publisher['@id'])
  assert.ok(html.includes(`<meta property="og:site_name" content="${siteName}" />`))
})

test('Vercel aliases redirect to the owned domain without redirecting the domain or local CMS', () => {
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  const aliases = ['motet-homepage.vercel.app', 'motet-homepage-peach10.vercel.app', 'motet-homepage-git-main-peach10.vercel.app', 'motet-homepage-b3gn7s8rm-peach10.vercel.app']
  const redirect = config.redirects?.find(rule => rule.has?.some(condition =>
    condition.type === 'host' && aliases.every(host => new RegExp(`^${condition.value}$`).test(host))))
  assert.ok(redirect, 'Every Vercel alias must resolve to the owned domain')
  assert.equal(redirect.source, '/:path*')
  assert.equal(redirect.destination, 'https://seoulmotetyouthchoir.com/:path*')
  assert.equal(redirect.permanent, true)
  const hostCondition = redirect.has.find(condition => condition.type === 'host')
  for (const host of ['seoulmotetyouthchoir.com', 'www.seoulmotetyouthchoir.com', '127.0.0.1', 'localhost', 'motet-homepage.vercel.app.example.com']) {
    assert.equal(new RegExp(`^${hostCondition.value}$`).test(host), false, host)
  }
})

test('all entry routes restrict framing to the same origin without disabling CMS previews', () => {
  for (const path of ['/', '/spirit', '/admin/editor', '/admin/editor-english', '/assets/app.js']) {
    const headers = headersFor(path)
    const directives = Object.fromEntries((headers['content-security-policy'] ?? '').split(';')
      .map(part => part.trim().split(/\s+/)).filter(([name]) => name).map(([name, ...values]) => [name, values]))
    assert.deepEqual(directives['frame-ancestors'], ["'self'"], path)
    assert.equal(headers['x-frame-options'], 'SAMEORIGIN', path)
    assert.deepEqual(directives['base-uri'], ["'self'"])
    assert.deepEqual(directives['object-src'], ["'none'"])
    assert.deepEqual(directives['form-action'], ["'self'"])
    assert.ok(directives['script-src'].includes("'self'"), path)
    assert.deepEqual(directives['script-src-attr'], ["'none'"], path)
    assert.deepEqual(directives['frame-src'], [
      "'self'", 'https://www.youtube-nocookie.com',
      'https://map.naver.com', 'https://*.map.naver.com',
      'https://map.kakao.com', 'https://*.map.kakao.com',
    ], 'only CMS previews, YouTube and the supported map providers may be embedded')
  }
})

test('responses disable content sniffing and do not expose URL paths to cross-origin sites', () => {
  const headers = headersFor('/contact')
  assert.equal(headers['x-content-type-options'], 'nosniff')
  assert.equal(headers['referrer-policy'], 'strict-origin-when-cross-origin')
})

test('the actual Vite server delivers the security policy and maps keep an origin-only referrer', async () => {
  const vite = await createServer({ logLevel: 'silent', server: { host: '127.0.0.1', port: 0, strictPort: false } })
  try {
    await vite.listen()
    for (const path of ['', 'admin/login', 'spirit', 'about?section=members', 'join', 'contact']) {
      const response = await fetch(new URL(path, vite.resolvedUrls.local[0]))
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('x-frame-options'), 'SAMEORIGIN')
      const html = await response.text()
      const refresh = html.match(/<script type="module">([^<]*?@react-refresh[^<]*?)<\/script>/)?.[1]
      assert.ok(refresh, 'Vite must inject React Refresh for this development-only exception')
      const hash = createHash('sha256').update(refresh.replace(/\r\n?/g, '\n')).digest('base64')
      const production = headersFor('/' + path)['content-security-policy']
      assert.equal(response.headers.get('content-security-policy'),
        production.replace("script-src 'self'", `script-src 'self' 'sha256-${hash}'`)
          .replace("connect-src 'self'", "connect-src 'self' ws://127.0.0.1:* ws://localhost:*"), path)
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
      assert.equal(response.headers.get('x-robots-tag'), 'noindex', path)
      assert.equal(response.headers.get('link'), headersFor('/' + path).link ?? null, path)
    }
    const origin = vite.resolvedUrls.local[0]
    const preview = await fetch(new URL('spirit?site-editor-preview=1', origin))
    assert.equal(preview.headers.get('link'), null)
    const googleHome = await fetch(origin, { headers: { 'User-Agent': 'Googlebot/2.1' } })
    assert.equal(googleHome.headers.get('x-robots-tag'), 'noindex', 'Vite previews may not be indexed')
    const sitemap = await fetch(new URL('sitemap.xml', origin))
    assert.match(sitemap.headers.get('content-type') ?? '', /xml/)
    assert.match(await sitemap.text(), /<loc>https:\/\/seoulmotetyouthchoir\.com\/<\/loc>/)
    const font = await fetch(new URL('fonts/Hahmlet-Variable.woff2', origin), { method: 'HEAD' })
    assert.match(font.headers.get('content-type') ?? '', /woff2/)
    const missing = await fetch(new URL('fonts/missing.woff2', origin), { headers: { accept: 'text/html' } })
    assert.equal(missing.status, 404)
    const { MapPreview } = await vite.ssrLoadModule('/src/components/common/MapPreview.tsx')
    const html = renderToStaticMarkup(createElement(MapPreview, { embedUrl: 'https://map.naver.com/p/embed/example', placeName: '검증 장소' }))
    assert.match(html, /<iframe[^>]*referrerPolicy="strict-origin-when-cross-origin"/)
    assert.match(html, /src="https:\/\/map\.naver\.com\/p\/embed\/example"/)
  } finally { await vite.close() }
})

test('public font and cache headers leave search policy and document routing intact', () => {
  const immutable = 'public, max-age=31536000, immutable'
  assert.equal(headersFor('/assets/index-D4TvWMmJ.js')['cache-control'], immutable)
  assert.equal(headersFor('/')['cache-control'], undefined)
  for (const path of ['/admin', '/admin/', '/admin/login', '/admin/join-applications?view=print', '/sample/admin/editor',
    '/?site-editor-preview=1', '/contact?site-editor-preview=1', '/sample/join?lang=en&site-editor-preview=1']) {
    const headers = headersFor(path)
    assert.equal(headers['cache-control'], 'private, no-store', path)
    assert.equal(headers['vercel-cdn-cache-control'], 'no-store', path)
    assert.equal(headers['cross-origin-resource-policy'], 'same-origin', path)
    assert.equal(headers.link, undefined, path)
  }
  for (const path of ['/administration', '/join', '/images/admin-help/example.webp', '/vendor/anime.esm.min.js',
    '/fonts/Hahmlet-Variable.woff2', '/videos/intro.mp4']) {
    assert.equal(headersFor(path)['cache-control'], undefined, path)
  }
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  const spa = config.rewrites.at(-1)
  assert.equal(config.rewrites.length, indexable.length)
  assert.equal(spa.destination, '/app.html')
  assert.equal(new RegExp('^' + spa.source + '$').test('/fonts/missing.woff2'), false)
  for (const path of ['/robots.txt', '/sitemap.xml']) {
    assert.equal(new RegExp('^' + spa.source + '$').test(path), true)
    assert.equal(headersFor(path)['x-robots-tag'], 'noindex')
    assert.equal(headersFor(path).link, undefined)
  }
  assert.match(headersFor('/?lang=en').link, /CormorantGaramond-Variable\.woff2.*crossorigin=anonymous/)
  assert.match(headersFor('/spirit').link, /Fraunces-Black-Latin\.woff2.*Hahmlet-Variable\.woff2/)
  for (const path of ['/about?section=members', '/join', '/concerts/event', '/notices/item?lang=en']) {
    assert.match(headersFor(path).link, /Hahmlet-Variable\.woff2.*crossorigin=anonymous/, path)
  }
  for (const path of ['/admin/login', '/sample/spirit', '/?motionBenchmark=1', '/about?site-editor-preview=1']) {
    assert.equal(headersFor(path).link, undefined, path)
  }
})
