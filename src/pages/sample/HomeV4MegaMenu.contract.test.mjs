import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const read = (relativePath) =>
  readFile(new URL(relativePath, import.meta.url), 'utf8')

const [
  pageSource,
  headerSource,
  megaMenuSource,
  mobileMenuSource,
  flowSource,
  cssSource,
  sharedHeaderCssSource,
  publicLayoutSource,
  appSource,
  navigationSource,
  spiritSource,
  homeSource,
  filmSource,
] =
  await Promise.all([
    read('./HomeV4SamplePage.tsx'),
    read('../../components/sample/home-v4/HomeV4SampleHeader.tsx'),
    read('../../components/sample/home-v4/HomeV4SampleMegaMenu.tsx'),
    read('../../components/sample/home-v4/HomeV4SampleMobileMenu.tsx'),
    read('../public/HomeSectionFlowSamplePage.tsx'),
    read('./HomeV4SamplePage.css'),
    read('../../components/sample/home-v4/HomeV4SampleHeader.css'),
    read('../../components/layout/PublicLayout.tsx'),
    read('../../App.tsx'),
    read('../../constants/navigation.ts'),
    read('../../components/spirit/SpiritHeritageExperience.tsx'),
    read('../public/HomePage.tsx'),
    read('../../components/home/HomeSpiritScoreBook.tsx'),
  ])

test('V4 can serve production home while preserving an isolated sample mode', () => {
  assert.match(pageSource, /<HomeV4SampleHeader mode=\{mode\} overFilm=\{overFilm\} transparentAtTop=\{viewport !== 'tablet'\} \/>/)
  assert.match(pageSource, /<HomeV4Experience mode="production" \/>/)
  assert.match(pageSource, /<HomeV4Experience mode="sample" \/>/)
  assert.match(
    pageSource,
    /<HomeRoute[\s\S]*aboutPresentation="collective-portrait"[\s\S]*joinOpenScorePresentation="figma-open-score"[\s\S]*\/>/,
  )
  assert.match(pageSource, /<Footer \/>/)
  assert.match(pageSource, /data-sample-mirror=\{isSample \? 'production-home' : undefined\}/)
  assert.match(pageSource, /data-surface-rule="rectilinear"/)
  assert.match(
    cssSource,
    /--home-v4-panel-ivory: #fffefa;/,
  )
  assert.match(
    cssSource,
    /\.join-open-score \{[\s\S]*--join-ivory: #fffdf9;[\s\S]*--join-paper: #fffdf9;/,
  )
  assert.match(
    cssSource,
    /:is\(\[data-flow-section='about'\], \[data-flow-section='join-letter'\]\) \{[\s\S]*background-color: var\(--home-v4-panel-ivory\) !important;/,
  )
  assert.match(
    cssSource,
    /@media \(min-width: 1366px\) and \(min-aspect-ratio: 151\/100\) and \(pointer: fine\) and \(not \(any-pointer: coarse\)\) \{\s*[^{}]*\.home-flow-body \{[\s\S]*--home-hero-handoff-start: clamp\(184px, 15vw, 208px\);[\s\S]*\.home-flow-body::before \{[\s\S]*background: var\(--home-v4-panel-ivory\) !important;/,
  )
})

test('V4 desktop keeps the left score rail compact', () => {
  assert.match(
    cssSource,
    /@media \(min-width: 1100px\) \{[\s\S]*\.score-flow-rail \{[\s\S]*width: 38px !important;/,
  )
})

test('desktop mega menu supports hover, pinned click, Escape, and focus return', () => {
  assert.match(headerSource, /setDesktopMenuPinned\(true\)/)
  assert.match(headerSource, /if \(!desktopMenuPinned\) \{[\s\S]*openDesktopMenu\(item\.href\)/)
  assert.match(headerSource, /onMouseLeave=\{scheduleDesktopClose\}/)
  assert.match(headerSource, /}, 160\)/)
  assert.match(headerSource, /event\.key !== 'Escape'/)
  assert.match(headerSource, /headerRef\.current\?\.contains/)
  assert.match(
    headerSource,
    /const trigger = desktopTriggerRef\.current[\s\S]*if \(!trigger\?\.isConnected\) return\s*restoringDesktopFocusRef\.current = true\s*trigger\.focus\(\{ preventScroll: true \}\)\s*restoringDesktopFocusRef\.current = false/,
  )
  assert.match(headerSource, /onFocus=\{[\s\S]*!desktopMenuPinned && !restoringDesktopFocusRef\.current[\s\S]*openDesktopMenu\(item\.href\)/)
  assert.match(headerSource, /onMouseEnter=\{\(event\) => \{\s*if \(!desktopMenuPinned\)/)
  assert.match(headerSource, /onClick=\{\(event\) => \{\s*desktopTriggerRef\.current = event\.currentTarget\s*toggleDesktopMenu\(item\.href\)/)
  assert.match(headerSource, /if \(mobileMenuOpen\) \{\s*closeMobileMenu\(\)\s*\} else \{\s*closeDesktopMenu\(\)/)
  assert.match(headerSource, /aria-controls=\{DESKTOP_MENU_ID\}/)
  assert.match(headerSource, /aria-expanded=\{isOpen\}/)
})

test('home and category links navigate independently of the submenu buttons', () => {
  assert.match(headerSource, /const homeHref = sampleHref\(mode === 'sample' \? '\/sample\/home-v4' : '\/'\)/)
  assert.match(headerSource, /className="home-v4-brand"\s*href=\{homeHref\}/)
  assert.match(headerSource, /aria-current=\{isHomeActive \? 'page' : undefined\}[^>]*href=\{homeHref\}/)
  assert.match(headerSource, /href=\{sampleHref\(`\$\{routePrefix\}\$\{item\.href\}`\)\}[\s\S]*?<\/a>\s*<button\s*aria-controls=\{DESKTOP_MENU_ID\}/)
  assert.match(mobileMenuSource, /href=\{sampleHref\(routePrefix \? `\$\{routePrefix\}\/home-v4` : '\/'\)\}/)
  assert.match(mobileMenuSource, /href=\{sampleHref\(`\$\{routePrefix\}\$\{sectionHref\}`\)\}\s*onClick=\{onNavigate\}[\s\S]*?<\/a>\s*<button\s*aria-controls=\{accordionId\}/)
})

test('V4 header preserves the production header density and pill CTA contract', () => {
  assert.match(headerSource, /home-v4-sample-header__bar max-w-content/)
  const compactQuery = headerSource.match(/const COMPACT_MENU_QUERY = '([^']+)'/)?.[1]
  assert.ok(compactQuery && sharedHeaderCssSource.replace(/\s+/g, ' ').includes(`@media ${compactQuery} {`))
  assert.match(headerSource, /window\.matchMedia\(COMPACT_MENU_QUERY\)/)
  assert.match(headerSource, /className="home-v4-sample-header__cta"/)
  assert.match(
    headerSource,
    /const joinApplicationHref = sampleHref\(`\$\{routePrefix\}\/join\?section=contact#application`\)/,
  )
  assert.match(
    headerSource,
    /className="home-v4-sample-header__cta"[\s\S]*href=\{joinApplicationHref\}[\s\S]*입단신청/,
  )
  assert.match(cssSource, /--home-v4-menu-content: 1024px/)
  assert.match(
    cssSource,
    /\.home-v4-sample-header__bar \{[\s\S]*max-width: 1280px;[\s\S]*min-height: 72px;[\s\S]*padding-inline: 48px;/,
  )
  assert.match(
    cssSource,
    /\.home-v4-sample-header__cta \{[\s\S]*min-height: 45px;[\s\S]*border-radius: 999px;/,
  )
  assert.match(
    cssSource,
    /\.home-v4-button \{[\s\S]*border-radius: 999px;/,
  )
})

test('mobile menu fills the viewport and lets every section expand into vertical rows', () => {
  assert.match(cssSource, /height: calc\(100dvh - 72px\)/)
  assert.match(
    cssSource,
    /\.home-v4-mobile-menu__accordion \{[\s\S]*display: grid;/,
  )
  assert.match(
    cssSource,
    /\.home-v4-mobile-menu__accordion > a \{[\s\S]*display: flex;[\s\S]*min-height: 44px;/,
  )
  assert.match(mobileMenuSource, /mobileMenuSections\.map/)
  assert.match(mobileMenuSource, /expandedSectionId/)
  assert.match(mobileMenuSource, /isExpanded \? '−' : '\+'/)
  assert.match(mobileMenuSource, /aria-controls=\{accordionId\}/)
  assert.match(mobileMenuSource, /aria-expanded=\{isExpanded\}/)
  assert.match(mobileMenuSource, /id=\{accordionId\}\s*inert=\{!isExpanded\}/)
  assert.match(mobileMenuSource, /onClick=\{\(\) => toggleSection\(section\.id\)\}/)
  assert.match(headerSource, /mobileTriggerRef\.current\?\.focus\(\)/)
  assert.match(headerSource, /onNavigate=\{\(\) => closeMobileMenu\(false\)\}/)
  assert.match(mobileMenuSource, /label: '공연·소식'/)
  assert.match(mobileMenuSource, /label: '갤러리'/)
  assert.match(mobileMenuSource, /label: '입단 안내'/)
  assert.match(mobileMenuSource, /label: '후원·문의'/)
  assert.doesNotMatch(mobileMenuSource, /↗/)
})

test('every public navigation category can open three editorial groups', () => {
  assert.match(headerSource, /publicNavigation\.slice\(1\)\.map/)
  assert.match(headerSource, /activeDesktopMenuHref === item\.href/)
  assert.match(megaMenuSource, /item: PublicNavigationItem/)
  assert.match(megaMenuSource, /code: '01'/)
  assert.match(megaMenuSource, /code: '02'/)
  assert.match(megaMenuSource, /code: '03'/)
  assert.match(
    megaMenuSource,
    /<nav[\s\S]*aria-label=\{isSampleEnglish \? `\$\{item\.label\} menu` : `\$\{item\.label\} 상세 메뉴`\}/,
  )
  assert.match(megaMenuSource, /label: '모테트 정신'/)
  assert.match(megaMenuSource, /label: '활동과 기록'/)
  assert.match(
    megaMenuSource,
    /'\/spirit': \['합창단 정신', '이어 온 정신', '함께하기'\]/,
  )
  assert.match(
    megaMenuSource,
    /'\/concerts': \['공연 안내', '일정과 기록', '공지와 소식'\]/,
  )
  assert.match(
    megaMenuSource,
    /'\/gallery': \['갤러리', '사진과 영상', '포스터 기록'\]/,
  )
  assert.match(
    megaMenuSource,
    /'\/join': \['입단 안내', '지원 준비', '절차와 문의'\]/,
  )
  assert.match(
    megaMenuSource,
    /'\/contact': \['후원·문의', '후원 안내', '문의와 위치'\]/,
  )
  assert.doesNotMatch(megaMenuSource, /label: '주요 페이지'/)
  assert.doesNotMatch(megaMenuSource, /label: '세부 안내'/)
  assert.match(megaMenuSource, /toRouteHref/)
  assert.match(megaMenuSource, /<ul>/)
  assert.doesNotMatch(megaMenuSource, /role="dialog"/)
})

test('both Spirit menus link to distinct sections on the public Spirit page', () => {
  const desktop = megaMenuSource.slice(megaMenuSource.indexOf('const spiritMenuGroups'), megaMenuSource.indexOf('const contextualGroupLabels'))
  const mobile = mobileMenuSource.slice(mobileMenuSource.indexOf("id: 'spirit'"), mobileMenuSource.indexOf("id: 'concerts'"))
  for (const section of ['overview', 'lineage', 'community', 'join']) {
    const id = `spirit-${section}`
    assert.ok(desktop.includes(`href: '/spirit#${id}'`), `desktop ${id}`)
    assert.ok(mobile.includes(`href: '/spirit#${id}'`), `mobile ${id}`)
    assert.ok(spiritSource.includes(`id="${id}"`), `missing target ${id}`)
  }
})

test('mobile and desktop links preserve the selected tab, section, filter and application anchor', () => {
  for (const href of [
    '/about?section=conductor', '/about?section=accompanist', '/about?section=members',
    '/concerts?filter=upcoming', '/concerts?filter=past',
    '/gallery?tab=photos', '/gallery?tab=videos', '/gallery?tab=posters',
    '/join?section=contact#application', '/contact?section=support',
  ]) {
    const desktop = href.startsWith('/about') ? megaMenuSource : navigationSource
    assert.ok(desktop.includes(`href: '${href}'`), `desktop ${href}`)
    assert.ok(mobileMenuSource.includes(`href: '${href}'`), `mobile ${href}`)
  }
  assert.match(megaMenuSource, /href=\{sampleHref\(toRouteHref\(link\.href, routePrefix\)\)\}/)
  assert.match(mobileMenuSource, /href=\{sampleHref\(`\$\{routePrefix\}\$\{link\.href\}`\)\}/)
})

test('the promoted V4 header and mega menu are shared by every production public route', () => {
  assert.match(
    publicLayoutSource,
    /<HomeV4SampleHeader mode="production" transparentAtTop=\{false\} \/>/,
  )
  assert.match(appSource, /path="\/" element=\{<HomeV4ProductionPage \/>\}/)
  assert.match(appSource, /path="home-classic" element=\{<HomeRoute \/>\}/)
  assert.match(headerSource, /const routePrefix = mode === 'sample' \? '\/sample' : ''/)
  assert.match(headerSource, /useLocation\(\)/)
  assert.match(headerSource, /currentPathname\.startsWith/)
  assert.match(sharedHeaderCssSource, /\.home-v4-mega-menu \{[\s\S]*position: absolute;/)
  assert.match(sharedHeaderCssSource, /@media \(max-width: 1365px\), \(any-pointer: coarse\),\s*\(min-width: 1366px\) and \(max-width: 1600px\) and \(max-aspect-ratio: 3\/2\) \{[\s\S]*\.home-v4-desktop-nav,\s*\.home-v4-mega-menu \{\s*display: none;\s*\}\s*\.home-v4-mobile-trigger \{\s*display: grid;/)
  assert.match(sharedHeaderCssSource, /prefers-reduced-motion: reduce/)
})

test('desktop surface is full-width, cardless, rectilinear, and responsive', () => {
  const menuBlock = cssSource.slice(
    cssSource.indexOf(
      ".public-shell-home-sample-v4[data-design-candidate='home-v4'] .home-v4-mega-menu {",
    ),
    cssSource.indexOf(
      ".public-shell-home-sample-v4[data-design-candidate='home-v4'] .home-v4-mobile-menu {",
    ),
  )

  assert.match(menuBlock, /right: 0/)
  assert.match(menuBlock, /left: 0/)
  assert.match(menuBlock, /border-radius: 0/)
  assert.match(menuBlock, /box-shadow: none/)
  assert.match(menuBlock, /grid-template-columns: repeat\(3/)
  assert.doesNotMatch(menuBlock, /border-radius: [1-9]/)
  assert.match(cssSource, /grid-template-columns: repeat\(2/)
  assert.match(cssSource, /prefers-reduced-motion: reduce/)
})

test('V4 shell does not override the production wave track box model', () => {
  const rootBlock = cssSource.slice(
    cssSource.indexOf(
      ".public-shell-home-sample-v4[data-design-candidate='home-v4'] {",
    ),
    cssSource.indexOf(
      ".public-shell-home-sample-v4[data-design-candidate='home-v4'] :focus-visible",
    ),
  )

  assert.doesNotMatch(rootBlock, /overflow-x:\s*clip/)
  assert.doesNotMatch(rootBlock, /box-sizing:\s*border-box/)
  assert.doesNotMatch(
    cssSource,
    /public-shell-home-sample-v4\[data-design-candidate='home-v4'\]\s+\*/,
  )
})

test('the production page shows gallery, full-screen choir film and support in order', () => {
  assert.match(pageSource, /<HomeRoute[\s\S]*performancePresentation="figma-template-carousel"\s*spiritPresentation="chorus-orbit"/)
  assert.match(homeSource, /performancePresentation === 'figma-template-carousel'\s*\? \(\s*<HomeGallery[\s\S]*?<HomeFlowSampleHold[^>]*variant="full"[^>]*>\s*<HomeSpiritScoreBook[\s\S]*?presentation=\{spiritPresentation\}[\s\S]*?tone="finale"[\s\S]*?performancePresentation !== 'figma-template-carousel' && \(\s*<GalleryPreview[\s\S]*?<SupportLetterFold/)
  assert.match(filmSource, /if \(presentation === 'chorus-orbit'\) \{\s*return <HomeSpiritChorusOrbit/)
})

test('the concert background moves with the programme as it covers the pinned join panel', () => {
  assert.match(cssSource, /\.home-flow-sample-chunk--stage\s*>\s*\.home-flow-sample-chunk__surface\s*\{\s*display: none;/)
  assert.match(cssSource, /\.home-flow-sample-chunk--stage\s+\.home-section--v4-performance\s*\{\s*margin-top: 0;/)
  assert.doesNotMatch(cssSource, /home-v4-stage-wave-rise-extended|--home-v4-stage-overtravel/)
})

test('desktop film sits under the transparent header until the support section approaches', () => {
  assert.match(
    cssSource,
    /@media \(min-width: 1366px\) and \(min-aspect-ratio: 151\/100\) and \(pointer: fine\) and \(not \(any-pointer: coarse\)\) and \(prefers-reduced-motion: no-preference\) \{[\s\S]*home-flow-sample-chunk--stage[\s\S]*home-flow-sample-chunk--finale[\s\S]*data-v4-hold-state='fixed'[\s\S]*@supports \(animation-timeline: view\(\)\)/,
  )
  assert.match(pageSource, /data-v4-hold-state/)
  assert.match(pageSource, /sampleHeader\.getBoundingClientRect\(\)\.bottom/)
  assert.match(pageSource, /flowRoot\.style\.setProperty/)
  assert.match(pageSource, /window\.addEventListener\('pageshow', syncRestoredScroll\)/)
  assert.match(pageSource, /window\.setTimeout\(update, 240\)/)
  assert.match(pageSource, /window\.addEventListener\('scroll', queueUpdate/)
  assert.match(pageSource, /const syncRestoredScroll = \(\) => \{[\s\S]*update\(\)/)
  assert.match(pageSource, /const fixedStart = trackTop - 1\s*const fixedEnd = finaleTop - safeHeaderOffset/)
  assert.match(pageSource, /setOverFilm\(holdState === 'fixed' && window\.scrollY < fixedEnd - 48\)/)
  assert.match(headerSource, /transparentAtTop && \(!isScrolled \|\| overFilm\) && !desktopMenuOpen && !mobileMenuOpen/)
  assert.match(pageSource, /if \(reducedMotionQuery\.matches\) \{\s*fullTrack\.removeAttribute\('data-v4-hold-state'\)/)
  assert.match(pageSource, /window\.removeEventListener\('pageshow', syncRestoredScroll\)/)
  assert.doesNotMatch(pageSource, /fixedBeforeWave/)
  assert.match(
    cssSource,
    /home-flow-sample-chunk--stage \{[\s\S]*margin-top: calc\([\s\S]*clamp\(56px, 7vh, 72px\)/,
  )
  assert.match(
    cssSource,
    /home-flow-sample-chunk--finale \{[\s\S]*margin-top: calc\([\s\S]*clamp\(48px, 7vh, 88px\)/,
  )
  assert.match(
    cssSource,
    /home-flow-sample-hold-track--full\[data-v4-hold-state='fixed'\]\s*\.home-flow-sample-hold \{\s*position: fixed;\s*top: 0;/,
  )
  assert.match(
    cssSource,
    /home-flow-sample-chunk--finale[\s\S]*home-flow-sample-chunk__content[\s\S]*animation: home-v4-wave-rise-solid[\s\S]*animation-range: entry 0% entry 100%/,
  )
  assert.match(cssSource, /@keyframes home-v4-wave-rise-solid/)
  assert.doesNotMatch(
    cssSource,
    /data-v4-(?:stage|finale)-phase='rising'/,
  )
})

test('V4 keeps the Figma-height Join panel eligible for the first wave hold', () => {
  assert.match(
    flowSource,
    /const allowTallEditorialPanel =[\s\S]*data-design-candidate='home-v4'/,
  )
  assert.match(
    flowSource,
    /isEditorialPanel &&[\s\S]*!canHoldEditorialPanel &&[\s\S]*!allowTallEditorialPanel/,
  )
})

test('V4 mobile disables both wave transitions and returns panels to normal flow', () => {
  assert.match(
    cssSource,
    /@media \(max-width: 1365px\), \(any-pointer: coarse\),\s*\(min-width: 1366px\) and \(max-width: 1600px\) and \(max-aspect-ratio: 3\/2\) \{[\s\S]*timeline-scope: none;[\s\S]*:is\(\.home-flow-sample-chunk--stage, \.home-flow-sample-chunk--finale\)[\s\S]*margin-top: 0;[\s\S]*view-timeline-name: none;/,
  )
  assert.match(
    cssSource,
    /:is\(\.home-flow-sample-chunk--stage, \.home-flow-sample-chunk--finale\)[\s\S]*\.home-flow-sample-chunk__surface \{[\s\S]*animation: none;[\s\S]*translate: none;/,
  )
  assert.match(
    cssSource,
    /\.home-flow-sample-chunk__edge \{[\s\S]*display: none !important;[\s\S]*visibility: hidden;/,
  )
  assert.match(
    cssSource,
    /home-flow-sample-chunk--finale[\s\S]*home-flow-sample-chunk__content \{[\s\S]*animation: none;[\s\S]*translate: none;/,
  )
})

test('rectilinear rule targets surfaces while preserving semantic dots', () => {
  const rectilinearBlock = cssSource.slice(
    cssSource.indexOf("[data-surface-rule='rectilinear']"),
    cssSource.indexOf('@keyframes home-v4-sample-menu-in'),
  )

  assert.match(rectilinearBlock, /\.home-quick-action-card/)
  assert.match(rectilinearBlock, /\.notice-program-notes/)
  assert.match(rectilinearBlock, /\.motion-program-panel/)
  assert.match(rectilinearBlock, /\.motet-score-cover/)
  assert.match(rectilinearBlock, /\.archive-folder-front/)
  assert.match(rectilinearBlock, /\.support-letter-card/)
  assert.doesNotMatch(rectilinearBlock, /\.rounded-pill/)
  assert.doesNotMatch(rectilinearBlock, /\.archive-inline-toggle/)
  assert.doesNotMatch(rectilinearBlock, /\.join-open-score__step-dot/)
  assert.doesNotMatch(rectilinearBlock, /\.home-hero-dot/)
})
