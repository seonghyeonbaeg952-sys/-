import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

const vite = await createServer({ configFile: false, appType: 'custom', cacheDir: 'node_modules/.vite-sample-header-language-test', logLevel: 'silent', server: { middlewareMode: true } })
after(() => vite.close())
const { SampleLanguageContext } = await vite.ssrLoadModule('/src/features/sample-language/useSampleLanguage.ts')
const { SiteEditorContext } = await vite.ssrLoadModule('/src/components/site-editor/useSiteEditor.ts')
const { sampleLanguageHref } = await vite.ssrLoadModule('/src/features/sample-language/sampleLanguageModel.ts')
const { translateEnglish } = await vite.ssrLoadModule('/src/features/sample-language/englishRegistry.ts')
const { HomeV4SampleHeader } = await vite.ssrLoadModule('/src/components/sample/home-v4/HomeV4SampleHeader.tsx')
const { HomeV4SampleMegaMenu } = await vite.ssrLoadModule('/src/components/sample/home-v4/HomeV4SampleMegaMenu.tsx')
const { HomeV4SampleMobileMenu } = await vite.ssrLoadModule('/src/components/sample/home-v4/HomeV4SampleMobileMenu.tsx')
const { Footer } = await vite.ssrLoadModule('/src/components/layout/Footer.tsx')
const { publicNavigation } = await vite.ssrLoadModule('/src/constants/navigation.ts')

function render(Component, props = {}, { enabled = true, language = 'en' } = {}) {
  const originalWindow = globalThis.window
  globalThis.window = { scrollY: 0 }
  const translate = (source, key) => enabled && language === 'en' ? translateEnglish(source, key) : source
  try {
    return renderToStaticMarkup(React.createElement(MemoryRouter, {
      basename: enabled ? '/sample' : undefined, initialEntries: [enabled ? '/sample/about?lang=en' : '/about'],
    }, React.createElement(SampleLanguageContext, { value: {
      enabled, isSample: enabled, language, setLanguage() {}, translate, translateData: value => value, translateHome: value => value,
      href: href => enabled ? sampleLanguageHref(href, language) : href,
    } }, React.createElement(SiteEditorContext, { value: {
      copy: (_page, key, source) => translate(source, key), documents: {}, device: 'desktop', isPreview: false,
    } }, React.createElement(Component, props)))))
  } finally {
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  }
}

const hrefs = html => [...html.matchAll(/href="([^"]*)"/g)].map(match => match[1].replaceAll('&amp;', '&'))

test('original header keeps original destinations and has no language controls', () => {
  const html = render(HomeV4SampleHeader, { mode: 'production' }, { enabled: false })
  assert.ok(hrefs(html).includes('/'))
  assert.ok(hrefs(html).includes('/join?section=contact#application'))
  assert.doesNotMatch(html, /sample-language-switch|lang=en/)
})

test('sample header offers a language dropdown at the far right and keeps its links inside the sample', () => {
  const html = render(HomeV4SampleHeader, { mode: 'production' })
  assert.match(html, /aria-label="Language: English"/)
  assert.match(html, /aria-expanded="false"/)
  assert.ok(html.indexOf('home-v4-mobile-trigger') < html.indexOf('sample-language-switch'))
  assert.ok(hrefs(html).includes('/sample/?lang=en'))
  assert.ok(hrefs(html).includes('/sample/join?section=contact&lang=en#application'))
})

test('desktop section titles link to their landing pages and have independent disclosure buttons', () => {
  const html = render(HomeV4SampleHeader, { mode: 'production' }, { enabled: false })
  const desktop = html.match(/<nav\b[^>]*class="home-v4-desktop-nav"[^>]*>(.*?)<\/nav>/)?.[1]
  assert.ok(desktop)
  assert.deepEqual(hrefs(desktop), publicNavigation.map(item => item.href))
  assert.match(desktop, /<a aria-current="page"[^>]*href="\/about"[^>]*>/)
  const buttons = [...desktop.matchAll(/<button\b[^>]*>/g)].map(match => match[0])
  assert.equal(buttons.length, publicNavigation.length - 1)
  for (const [index, button] of buttons.entries()) {
    assert.ok(button.includes(`aria-label="${publicNavigation[index + 1].label} 하위 메뉴"`))
    assert.match(button, /aria-expanded="false"/)
    assert.doesNotMatch(button, /aria-haspopup|href=/)
  }
  const english = render(HomeV4SampleHeader, { mode: 'production' })
  assert.match(english, /href="\/sample\/about\?lang=en"/)
  assert.match(english, /aria-label="About the Choir submenu"/)
})

test('every mega-menu and mobile menu link keeps its query, fragment and language', () => {
  const menu = publicNavigation.find(item => item.href === '/spirit')
  const mega = render(HomeV4SampleMegaMenu, { id: 'desktop', item: { ...menu, label: 'Our Spirit' }, onMouseEnter() {}, onMouseLeave() {}, onNavigate() {}, routePrefix: '' })
  const mobile = render(HomeV4SampleMobileMenu, { id: 'mobile', onNavigate() {}, routePrefix: '' })
  assert.match(mega, /aria-label="Our Spirit menu"/)
  for (const href of [...hrefs(mega), ...hrefs(mobile)]) {
    assert.ok(href.startsWith('/sample/'), href)
    assert.equal(new URL(href, 'https://sample.invalid').searchParams.get('lang'), 'en')
    assert.ok(!href.includes('/sample/sample'), href)
  }
  assert.ok(hrefs(mega).includes('/sample/spirit?lang=en#spirit-lineage'))
  assert.ok(hrefs(mobile).includes('/sample/join?section=contact&lang=en#application'))
})

test('collapsed mobile sections keep their destinations inert while the expanded section stays interactive', () => {
  const html = render(HomeV4SampleMobileMenu, { id: 'mobile', onNavigate() {}, routePrefix: '' })
  const panels = [...html.matchAll(/<div\b([^>]*class="home-v4-mobile-menu__accordion"[^>]*)>([\s\S]*?)<\/div>/g)]

  assert.equal(panels.length, 6)
  for (const [, attributes, contents] of panels) {
    assert.ok(hrefs(contents).length > 0, 'Each panel retains its navigation destinations')
    if (attributes.includes('data-expanded="true"')) {
      assert.doesNotMatch(attributes, /\binert(?:=|\s|$)/)
    } else {
      assert.match(attributes, /\binert(?:=|\s|$)/, 'Collapsed destinations must not accept keyboard focus')
    }
  }
})

test('mobile titles remain direct links while touch targets independently expand the category', () => {
  const html = render(HomeV4SampleMobileMenu, { id: 'mobile', currentPathname: '/about', onNavigate() {}, routePrefix: '' })
  const rows = [...html.matchAll(/<div class="home-v4-mobile-menu__row[^>]*>\s*(<a\b[^>]*>.*?)\s*(<button\b[^>]*>.*?)<\/div>/g)]
  assert.equal(rows.length, 6)
  assert.ok(hrefs(rows[0][1]).includes('/sample/about?lang=en'))
  assert.match(rows[0][1], /aria-current="page"/)
  assert.match(rows[0][2], /aria-label="About the Choir submenu"/)
  assert.match(rows[0][2], /aria-expanded="true"/)
  assert.match(rows[0][2], /aria-controls="mobile-about"/)
})

test('mobile menus open the current section and mark one exact destination across filters and anchors', () => {
  for (const [currentPathname, currentSearch, currentHash, group, currentHref] of [
    ['/about', '?section=history', '', 'about', '/about?section=history'],
    ['/notices', '?filter=important&q=test', '', 'concerts', '/notices?filter=important'],
    ['/notices', '', '', 'concerts', '/notices'],
    ['/gallery', '?tab=videos&lang=en', '', 'gallery', '/gallery?tab=videos'],
    ['/join', '?section=contact', '#application', 'join', '/join?section=contact#application'],
    ['/contact', '', '#support', 'contact', '/contact?section=support'],
    ['/spirit', '', '#spirit-community', 'spirit', '/spirit#spirit-community'],
  ]) {
    const html = render(HomeV4SampleMobileMenu, {
      id: 'mobile', routePrefix: '', onNavigate() {}, currentPathname, currentSearch, currentHash,
    }, { enabled: false })
    assert.ok(html.includes(`aria-controls="mobile-${group}" aria-expanded="true"`), currentPathname)
    const current = [...html.matchAll(/<a\b[^>]*aria-current="page"[^>]*>/g)]
    assert.deepEqual(hrefs(current.map(([tag]) => tag).join('')), [currentHref])
  }
})

test('sample footer localises router links once and leaves admin outside the sample', () => {
  const html = render(Footer)
  const internal = hrefs(html).filter(href => href.startsWith('/'))
  assert.ok(internal.includes('/admin/login'))
  for (const href of internal.filter(href => href !== '/admin/login')) {
    assert.ok(href.startsWith('/sample'), href)
    assert.ok(!href.includes('/sample/sample'), href)
    assert.equal(new URL(href, 'https://sample.invalid').searchParams.get('lang'), 'en')
  }
})
