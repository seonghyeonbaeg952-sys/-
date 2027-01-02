import assert from 'node:assert/strict'
import { after, test } from 'node:test'

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

const vite = await createServer({
  appType: 'custom',
  cacheDir: 'node_modules/.vite-hero-image-test',
  configFile: false,
  logLevel: 'silent',
  root: process.cwd(),
  server: { middlewareMode: true },
})
const { HomeHeroSlideshow } = await vite.ssrLoadModule(
  '/src/components/home/HomeHeroSlideshow.tsx',
)
const { AboutPreview } = await vite.ssrLoadModule('/src/components/home/AboutPreview.tsx')
const { SampleLanguageContext } = await vite.ssrLoadModule(
  '/src/features/sample-language/useSampleLanguage.ts',
)
after(() => vite.close())

const originalUrl = 'https://example.supabase.co/storage/v1/object/public/site-images/hero/choir.jpg'
const firstSlide = {
  id: 'public-hero',
  title: 'CMS title',
  subtitle: 'CMS subtitle',
  description: 'CMS description',
  image_url: originalUrl,
  image_alt: 'CMS choir photo',
  primary_cta_label: 'CMS primary',
  primary_cta_href: '/join',
  secondary_cta_label: 'CMS secondary',
  secondary_cta_href: '/about',
  display_order: 1,
  is_visible: true,
}

function render(width, slides = [firstSlide], { coarse = false, height = 900, language = 'ko', includePortrait = false } = {}) {
  const originalWindow = globalThis.window
  globalThis.window = {
    innerWidth: width,
    innerHeight: height,
    location: { pathname: '/' },
    matchMedia: query => ({ matches: query === '(pointer: coarse)' || query === '(any-pointer: coarse)' ? coarse : query === '(min-width: 1024px)' ? width >= 1024 : false }),
  }
  try {
    const languageContext = {
      enabled: true, isSample: false, language, setLanguage() {},
      translate: source => source, translateData: data => data, translateHome: data => data,
      href: href => href,
    }
    return renderToStaticMarkup(createElement(MemoryRouter, null,
      createElement(SampleLanguageContext, { value: languageContext },
        createElement(HomeHeroSlideshow, { slides }),
        includePortrait ? createElement(AboutPreview, {
          presentation: 'collective-portrait',
          collectivePortraitImage: { src: firstSlide.image_url, alt: firstSlide.image_alt, caption: '' },
        }) : null),
    ))
  } finally {
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  }
}

function heroImage(html) {
  return html.match(/<img\b[^>]*class="size-full object-cover object-center"[^>]*>/)?.[0] ?? ''
}

const poster = {
  ...firstSlide, poster_only: true, mobile_image_url: '/images/vertical.png',
  poster_href: '/join?section=contact#application', title: '2027 단원 모집',
}

test('only the recruitment poster gets a ten-second progress track', () => {
  const next = { ...firstSlide, id: 'next', display_order: 2 }
  for (const [slide, ms] of [
    [poster, 10000],
    [{ ...poster, poster_href: '/concerts' }, 5000],
    [{ ...poster, poster_only: false }, 5000],
    [firstSlide, 5000],
  ]) {
    assert.ok(render(390, [slide, next]).includes(`animation-duration:${ms}ms`))
  }
})

test('a standalone poster preserves both sources, one accessible link and no branded hero copy', () => {
  const html = render(390, [poster])
  assert.match(html, /data-poster-only="true"/)
  assert.match(html, /<source media="\(orientation: portrait\)" srcSet="\/images\/vertical.png"/)
  assert.ok(html.includes('src="' + originalUrl + '"'))
  assert.match(html, /href="\/join\?section=contact#application"/)
  assert.doesNotMatch(html, /home-hero-title-en|home-hero-cta-row|home-hero-controls|home-hero-background-image/)
  assert.equal((html.match(/<a /g) ?? []).length, 1)
})

test('the English recruitment poster uses artwork for both orientations without replacing CMS art', () => {
  const base = '/images/hero/smyc-recruitment-2027-duet'
  const duet = { ...poster, image_url: base + '.png', mobile_image_url: base + '-mobile.png' }
  const english = slide => render(390, [slide], { language: 'en' })
  const ko = render(1440, [duet])
  assert.ok(ko.includes('src="' + base + '.png"'))
  assert.ok(ko.includes('srcSet="' + base + '-mobile.png"'))
  const en = english(duet)
  assert.ok(en.includes('src="' + base + '-en.svg"'))
  assert.ok(en.includes('srcSet="' + base + '-en-mobile.svg"'))
  assert.doesNotMatch(en, /duet(-mobile)?\.png/)
  const custom = english({ ...duet, image_url: originalUrl, mobile_image_url: undefined })
  assert.ok(custom.includes('src="' + originalUrl + '"'))
  assert.doesNotMatch(custom, /duet|<source/)
  assert.ok(english({ ...duet, mobile_image_url: '/images/custom.png' }).includes('srcSet="/images/custom.png"'))
})

test('poster controls remain available, hidden slides and unsafe links stay out of the DOM', () => {
  const html = render(1440, [
    { ...poster, poster_href: 'javascript:alert(1)', mobile_image_url: null },
    { ...firstSlide, id: 'next', display_order: 2 },
    { ...poster, id: 'hidden', is_visible: false, image_url: '/hidden.png' },
  ])
  assert.match(html, /home-hero-controls/)
  assert.match(html, /home-hero-autoplay-progress/)
  assert.doesNotMatch(html, /javascript:|hidden.png|<source|<a /)
  const photo = render(1440, [{ ...poster, poster_only: false }])
  assert.match(photo, /home-hero-title-en/)
  assert.doesNotMatch(photo, /data-poster-only|vertical.png|#application/)
})

test('hero photos carry the CMS description, a trimmed title, or a localized fallback', () => {
  for (const width of [390, 834, 1440]) {
    assert.match(heroImage(render(width)), /alt="CMS choir photo"/)
    const missing = { ...firstSlide, image_alt: '   ', title: '  Choir rehearsal  ' }
    assert.match(heroImage(render(width, [missing])), /alt="Choir rehearsal"/)
    const blank = { ...missing, title: '' }
    assert.match(heroImage(render(width, [blank])), /alt="서울모테트청소년합창단"/)
    assert.match(heroImage(render(width, [blank], { language: 'en' })), /alt="Seoul Motet Youth Choir"/)
  }
})

test('the shared performance caption also fits a group portrait and is announced by the selected panel only', () => {
  for (const [language, image_alt, description] of [
    ['ko', '함께 노래하는 서울모테트청소년합창단의 공연 장면', '공연복을 입고 함께 선 서울모테트청소년합창단 단원들'],
    ['en', 'Seoul Motet Youth Choir singing together in concert', 'Members of Seoul Motet Youth Choir in concert attire'],
  ]) {
    const html = render(390, [{ ...firstSlide, image_alt }, { ...firstSlide, id: 'second', display_order: 2 }], { language })
    assert.ok(heroImage(html).includes('alt="' + description + '"'))
    assert.ok(html.includes('role="tabpanel" aria-label="' + description + '"'))
    assert.match(html, /<div aria-hidden="true" class="size-full"><div[^>]*home-hero-background-image[^>]*><img\b/)
  }
})

test('photos and recruitment posters share one localized page heading', () => {
  for (const [language, name] of [['ko', '서울모테트청소년합창단'], ['en', 'Seoul Motet Youth Choir']]) {
    for (const slide of [firstSlide, poster]) {
      const html = render(390, [slide], { language })
      const headings = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)]
      assert.equal(headings.length, 1)
      assert.ok(headings[0][1].includes(name))
      assert.ok(!headings[0][1].includes(slide.image_alt))
    }
  }
})

test('the hero shows its main wordmark and accent rule without a duplicate eyebrow', () => {
  for (const language of ['ko', 'en']) {
    const html = render(1440, [firstSlide], { language })
    assert.match(html, /<h1[^>]*\bhome-hero-title-en\b/)
    assert.match(html, /class="mb-6 h-1 w-16 rounded-full bg-gold-warm"/)
    assert.doesNotMatch(html, /<p class="type-eyebrow\b/)
  }
})

for (const width of [390, 519, 834, 1023, 1024, 1180, 1365]) {
  test(`${width}px hero uses the same CMS original without a width-only downsample`, () => {
    const image = heroImage(render(width))
    assert.ok(image.includes(`src="${originalUrl}"`), image)
    assert.doesNotMatch(image, /srcSet=|render\/image/)
    assert.match(image, /loading="eager"/)
    assert.match(image, /fetchPriority="high"/)
  })
}

test('1366px touch tablet keeps the original image and tablet composition', () => {
  const image = heroImage(render(1366, [firstSlide], { coarse: true, height: 1024 }))
  assert.ok(image.includes(`src="${originalUrl}"`), image)
  assert.doesNotMatch(image, /srcSet=|render\/image/)
})

for (const width of [1366, 1440]) {
  test(`${width}px hero retains the desktop responsive transform and image selection`, () => {
    const image = heroImage(render(width))
    assert.match(image, /sizes="100vw"/)
    assert.match(image, /render\/image\/public\/site-images\/hero\/choir.jpg\?width=3840&amp;quality=92&amp;resize=contain/)
    assert.match(image, /srcSet="[^\"]*960w[^\"]*3840w"/)
  })
}

test('the desktop portrait reuses the hero photo candidates to avoid a second full-size download', () => {
  const html = render(1536, [firstSlide], { includePortrait: true })
  const hero = heroImage(html)
  const portrait = html.match(/<img\b[^>]*class="size-full object-cover people-photo-tone"[^>]*>/)?.[0] ?? ''
  assert.match(portrait, /alt="CMS choir photo"/)
  assert.match(portrait, /loading="lazy"/)
  for (const attribute of ['sizes', 'src', 'srcSet']) {
    const pattern = new RegExp(`\\b${attribute}="([^"]+)"`)
    assert.ok(hero.match(pattern)?.[1], attribute)
    assert.equal(portrait.match(pattern)?.[1], hero.match(pattern)[1], attribute)
  }
})

test('original-image selection still filters hidden slides and does not eagerly render every slide', () => {
  const html = render(390, [
    { ...firstSlide, id: 'hidden', image_url: '/must-not-publish.jpg', display_order: 0, is_visible: false },
    firstSlide,
    { ...firstSlide, id: 'next', image_url: '/next-photo.jpg', display_order: 2 },
  ])
  assert.doesNotMatch(html, /must-not-publish.jpg|src="\/next-photo.jpg"/)
  assert.equal((html.match(/class="size-full object-cover object-center"/g) ?? []).length, 1)
  assert.match(html, /다음 Hero 슬라이드 보기/)
  assert.match(html, /이전 Hero 슬라이드 보기/)
})

test('tablet hero keeps an accessible playback control when multiple CMS slides are visible', () => {
  const html = render(1180, [firstSlide, { ...firstSlide, id: 'next', display_order: 2 }], { height: 820 })
  assert.match(html, /Hero 슬라이드 자동 재생 일시정지/)
  assert.match(html, /다음 Hero 슬라이드 보기/)
})

test('English hero tabs expose indexed English image names', () => {
  const html = render(390, [firstSlide, { ...firstSlide, id: 'next', display_order: 2 }], { language: 'en' })
  const names = [...html.matchAll(/<button aria-label="([^"]+)"[^>]*role="tab"/g)].map(match => match[1])
  assert.deepEqual(names, ['Show hero image 1', 'Show hero image 2'])
  names.forEach(name => assert.doesNotMatch(name, /[가-힣]/))
})

test('English hero offers an English pause action while autoplay is running', () => {
  const html = render(390, [firstSlide, { ...firstSlide, id: 'next', display_order: 2 }], { language: 'en' })
  assert.match(html, /aria-label="Pause hero slideshow autoplay"/)
})

test('Korean hero retains indexed image names and the default pause action', () => {
  const html = render(390, [firstSlide, { ...firstSlide, id: 'next', display_order: 2 }])
  assert.match(html, /aria-label="1번째 Hero 이미지 보기"/)
  assert.match(html, /aria-label="2번째 Hero 이미지 보기"/)
  assert.match(html, /aria-label="Hero 슬라이드 자동 재생 일시정지"/)
})

test('hero playback survives language changes and fades both ways for recruitment', { skip: !process.env.SMYC_PLAYWRIGHT_MODULE }, async () => {
  const entry = `
    import { createElement, useState } from 'react';
    import { createRoot } from 'react-dom/client';
    import { MemoryRouter } from 'react-router';
    import { HomeHeroSlideshow } from '/src/components/home/HomeHeroSlideshow.tsx';
    import { SampleLanguageContext } from '/src/features/sample-language/useSampleLanguage.ts';
    const slides = ${JSON.stringify([ { ...firstSlide, image_url: '/test-photo-one.svg' }, { ...firstSlide, id: 'next', image_url: '/test-photo-two.svg', display_order: 2 } ])};
    if (location.hash === '#poster') slides.push(${JSON.stringify({
      ...poster, id: 'recruitment', image_url: '/test-photo-poster.svg', mobile_image_url: null, display_order: 3,
    })});
    function Fixture() {
      const [language, setLanguage] = useState('en');
      const value = { enabled: true, isSample: false, language, setLanguage,
        translate: text => text, translateData: data => data, translateHome: data => data, href: href => href };
      return createElement(MemoryRouter, null, createElement(SampleLanguageContext, { value },
        createElement('button', { onClick: () => setLanguage(current => current === 'en' ? 'ko' : 'en') }, 'Switch fixture language'),
        createElement(HomeHeroSlideshow, { slides, intervalMs: 60000 })));
    }
    createRoot(document.getElementById('fixture')).render(createElement(Fixture));`
  const server = await createServer({
    root: process.cwd(), configFile: false, appType: 'custom', logLevel: 'silent',
    cacheDir: 'node_modules/.vite-hero-controls-test',
    server: { host: '127.0.0.1', port: 0 },
    plugins: [{ name: 'offline-hero-controls-language-fixture', configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        if (request.url !== '/__hero-controls-fixture') return next()
        try {
          const html = `<!doctype html><html><head><meta charset="utf-8"><title>Hero controls language fixture</title><style>.home-hero-controls button{min-width:44px;min-height:44px}</style></head><body><div id="fixture"></div><script type="module">${entry}</script></body></html>`
          response.setHeader('Content-Type', 'text/html; charset=utf-8')
          response.end(await server.transformIndexHtml(request.url, html))
        } catch (error) { next(error) }
      })
    } }],
  })
  let browser
  try {
    await server.listen()
    const { chromium } = await import(process.env.SMYC_PLAYWRIGHT_MODULE)
    browser = await chromium.launch({ headless: true, executablePath: process.env.SMYC_PLAYWRIGHT_EXECUTABLE })
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const origin = new URL(server.resolvedUrls.local[0]).origin
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
    let releasePhoto
    const photoReady = new Promise(resolve => { releasePhoto = resolve })
    await page.route('**/test-photo-*.svg', async route => {
      if (route.request().url().endsWith('two.svg')) await photoReady
      await route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="navy"/></svg>' })
    })
    await page.goto(`${origin}/__hero-controls-fixture`)
    const frames = page.locator('.home-hero-slide')
    await frames.first().locator('img').evaluate(image => image.decode())
    assert.equal(await page.getByRole('tabpanel', { name: firstSlide.image_alt }).count(), 1)
    assert.equal(await page.getByRole('img', { name: firstSlide.image_alt }).count(), 0)
    await page.getByRole('tab').nth(1).click()
    assert.equal(await frames.first().evaluate(el => el.classList.contains('home-hero-slide-active')), true, 'the previous photograph stays until the next one loads')
    await page.getByRole('tab').first().click()
    await page.getByRole('tab').nth(1).click()
    releasePhoto()
    await page.waitForFunction(() => document.querySelectorAll('.home-hero-slide')[1].classList.contains('home-hero-slide-active'), undefined, { timeout: 5000 })
    const playback = page.locator('.home-hero-arrow-group button').first()
    await playback.click()
    assert.equal(await playback.getAttribute('aria-label'), 'Resume hero slideshow autoplay')
    assert.equal(await page.locator('.home-hero-autoplay-progress').getAttribute('data-paused'), 'true')
    assert.equal(await page.getByRole('tab', { name: 'Show hero image 2', exact: true }).getAttribute('aria-selected'), 'true')

    await page.getByRole('button', { name: 'Switch fixture language', exact: true }).click()
    assert.equal(await playback.getAttribute('aria-label'), 'Hero 슬라이드 자동 재생 시작')
    assert.equal(await page.getByRole('tab', { name: '2번째 Hero 이미지 보기', exact: true }).getAttribute('aria-selected'), 'true')
    assert.equal(await page.locator('.home-hero-autoplay-progress').getAttribute('data-paused'), 'true')

    await page.getByRole('button', { name: 'Switch fixture language', exact: true }).click()
    await page.getByRole('button', { name: 'Resume hero slideshow autoplay', exact: true }).click()
    assert.equal(await playback.getAttribute('aria-label'), 'Pause hero slideshow autoplay')
    assert.equal(await page.locator('.home-hero-autoplay-progress').getAttribute('data-paused'), 'false')
    assert.equal(await page.getByRole('tab', { name: 'Show hero image 2', exact: true }).getAttribute('aria-selected'), 'true')
    await page.locator('.home-hero-arrow-group button').last().click()
    assert.equal(await page.getByRole('tab', { name: 'Show hero image 1', exact: true }).getAttribute('aria-selected'), 'true')
    const tabs = page.locator('.home-hero-dots [role="tab"]')
    await tabs.first().focus()
    for (const [key, expected] of [['ArrowLeft', 1], ['ArrowRight', 0], ['End', 1], ['Home', 0]]) {
      await page.keyboard.press(key)
      const target = tabs.nth(expected)
      assert.equal(await target.getAttribute('aria-selected'), 'true')
      assert.equal(await target.evaluate(tab => tab === document.activeElement), true)
      assert.equal(await target.evaluate(tab => document.getElementById(tab.getAttribute('aria-controls'))?.getAttribute('aria-hidden')), 'false')
      assert.equal(await page.locator('.home-hero-dots [tabindex="0"]').count(), 1)
    }
    assert.equal(await page.locator('.home-hero-autoplay-progress').getAttribute('data-paused'), 'true')
    await page.goto(`${origin}/__hero-controls-fixture#poster`)
    await page.reload()
    await frames.first().locator('img').evaluate(image => image.decode())
    const hero = page.locator('.home-hero-section')
    const progress = page.locator('.home-hero-autoplay-progress span')
    await tabs.nth(1).click()
    await page.waitForSelector('.home-hero-slide-active img[src="/test-photo-two.svg"]')
    assert.equal(await hero.getAttribute('data-hero-fade'), null)
    const originalBar = await progress.elementHandle()
    await tabs.nth(2).click()
    await page.waitForFunction(() => {
      if (!document.querySelector('[data-hero-fade="out"]')) return false
      document.querySelectorAll('.home-hero-dot')[1].click()
      return true
    })
    await page.waitForSelector('.home-hero-autoplay-progress[data-paused="false"]', { state: 'attached' })
    assert.equal(await originalBar.evaluate(bar => bar.isConnected), false)
    assert.equal(await hero.getAttribute('data-hero-fade'), null)
    for (const [index, duration] of [[2, '10s'], [0, '60s']]) {
      await tabs.nth(index).click()
      await page.waitForFunction(i => document.querySelectorAll('.home-hero-slide')[i].classList.contains('home-hero-slide-active'), index)
      assert.equal(await hero.getAttribute('data-hero-fade'), 'in')
      assert.equal(await progress.evaluate(bar => getComputedStyle(bar).animationDuration), duration)
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
    await server.close()
  }
})
