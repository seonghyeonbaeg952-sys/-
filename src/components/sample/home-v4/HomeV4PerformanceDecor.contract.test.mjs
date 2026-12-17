import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const read = name => readFile(new URL(name, import.meta.url), 'utf8')
const [carousel, styles, photoCatalog] = await Promise.all([
  read('./HomeV4PerformanceCarousel.tsx'),
  read('./HomeV4PerformanceCarousel.css'),
  read('../../../features/site-photos/sitePhotoCatalog.ts'),
])

// Keep selector checks local. An unrelated element further down the stylesheet
// must not satisfy a hinge, focus or sizing assertion for this element.
const css = styles.replace(/\/\*[\s\S]*?\*\//g, '')
const motion = css.match(/@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/)
const base = css.replace(motion?.[0] ?? '', '')
function declarations(source, selector) {
  const rules = [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selectors]) => selectors.split(',').some(item => item.trim() === selector))
    .map(([, , body]) => body)
  assert.ok(rules.length, 'Missing CSS rule for ' + selector)
  return rules.join('\n')
}

test('cover and spread share one grid cell and keep the taller content in normal flow while folded', () => {
  assert.match(declarations(base, '.concert-folio__stage'), /display:\s*grid/)
  for (const surface of ['cover', 'spread']) {
    const rule = declarations(base, '.concert-folio__' + surface)
    assert.match(rule, /grid-area:\s*1\s*\/\s*1/)
    assert.doesNotMatch(rule, /position:\s*(?:absolute|fixed)|display:\s*none/)
    const hidden = declarations(base, ".concert-folio[data-open='" + (surface === 'cover') + "'] .concert-folio__" + surface)
    assert.match(hidden, /visibility:\s*hidden/)
    assert.match(hidden, /pointer-events:\s*none/)
    assert.doesNotMatch(hidden, /display:\s*none|(?:max-)?height:\s*0/)
  }
  for (const selector of ['.concert-folio__stage', '.concert-folio__spread', '.concert-folio__panel', '.concert-folio__leaf li']) {
    assert.doesNotMatch(declarations(css, selector), /(?:^|;)\s*(?:max-)?height:\s*(?!\s*auto)|overflow(?:-y)?:\s*(?:hidden|clip|auto|scroll)/)
  }
  assert.doesNotMatch(css, /line-clamp|text-overflow:\s*ellipsis/)
  assert.match(css, /overflow-wrap:\s*anywhere/)
})

test('outer leaves pivot on opposite inner edges, the centre stays flat and the fold reverses on close', () => {
  assert.ok(motion, '3D turns must respect reduced motion')
  const fold = motion[1]
  assert.match(declarations(base, '.concert-folio__stage'), /perspective:\s*[1-9]/)
  assert.match(declarations(base, '.concert-folio__spread'), /transform-style:\s*preserve-3d/)
  assert.match(declarations(base, '.concert-folio__panel'), /backface-visibility:\s*hidden/)
  for (const [panel, origin, direction] of [['art', 'right', 1], ['leaf', 'left', -1]]) {
    const selector = '.concert-folio__' + panel
    assert.ok(declarations(base, selector).includes('transform-origin: ' + origin + ' center'))
    const folded = declarations(fold, ".concert-folio[data-open='false'] " + selector)
    const angle = Number(folded.match(/rotateY\((-?[\d.]+)deg\)/)?.[1])
    assert.ok(angle * direction >= 90, panel + ' must fold toward the centre')
    for (const rule of [folded, declarations(fold, selector)]) {
      assert.match(rule, /transition:\s*transform\s*[\d.]+m?s/)
    }
  }
  assert.doesNotMatch(fold, /\.concert-folio__info\b/)
  assert.match(declarations(fold, ".concert-folio[data-open='true'] .concert-folio__cover"), /rotateY\(/)
  assert.match(declarations(fold, ".concert-folio[data-open='false'] .concert-folio__spread"), /rotateY\(/)
})

test('reduced motion retains direct state changes without timed rotation or delayed controls', () => {
  assert.doesNotMatch(base, /rotateY\(|transition:\s*transform|animation:\s*fold/)
  assert.doesNotMatch(carousel, /setTimeout\(|onTransitionEnd=|onAnimationEnd=/)
  assert.match(declarations(base, '.concert-edition button:focus-visible'), /outline:/)
  assert.match(declarations(base, '.concert-edition__switcher button'), /min-height:\s*44px/)
  assert.match(declarations(base, '.concert-folio__switch'), /min-height:\s*(?:4[4-9]|[5-9]\d)px/)
})

test('poster keeps its ratio, broken URLs use the archive and both CMS background slots are available', () => {
  assert.match(declarations(base, '.concert-folio__cover img'), /object-fit:\s*contain/)
  assert.match(carousel, /getSafeHttpUrl\(concert\.poster_url\)/)
  assert.match(carousel, /poster !== failedUrl[\s\S]*?onError=\{\(\) => setFailedUrl\(poster\)\}[\s\S]*?<SiteImage alt="" src="\/images\/home-v6\/hero-performance\.jpg"/)
  for (const [target, slot] of [['.concert-folio', 'brochure-stage'], ['.concert-folio__panel', 'brochure-paper']]) {
    assert.ok(photoCatalog.includes("background('" + slot + "'"))
    assert.ok(declarations(base, target).includes('var(--site-photo-' + slot + ','))
  }
})
