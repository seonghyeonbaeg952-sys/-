import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import test from 'node:test'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('Spirit keeps its display faces and uses the shared Korean body family', async () => {
  const cssSource = await read('./spirit-heritage.css')

  assert.match(cssSource, /--spirit-display:\s*"Fraunces"/)
  assert.match(cssSource, /--spirit-editorial:\s*"Bodoni Moda"/)
  assert.match(cssSource, /\.spirit-heritage__eyebrow\s*\{[^}]*font-family:\s*var\(--font-display-en\)/)
  assert.match(cssSource, /--spirit-brush:\s*"Nanum Brush Script"/)
  assert.match(cssSource, /font-family:\s*var\(--font-body-kr,\s*var\(--font-sans-kr\)\)/)

  assert.match(cssSource, /\.spirit-heritage__display-title\s*\{[\s\S]*font-family:\s*var\(--spirit-display\)/)
  // The owner retired the manifesto, education and watermark sections.
  // Keep role contracts on the four sections that are still rendered.
  assert.match(cssSource, /\.spirit-heritage__one-voice\s*\{[\s\S]*font-family:\s*var\(--spirit-editorial\)/)
})

test('the site never imports or declares Noto Sans in CSS or HTML', async () => {
  const files = ['../../index.html']
  for (const root of ['../../src/', '../../public/']) {
    const paths = await readdir(new URL(root, import.meta.url), { recursive: true })
    files.push(...paths.filter(path => /\.(css|html)$/i.test(path)).map(path => root + path.replaceAll('\\', '/')))
  }
  for (const file of files) {
    assert.equal(/noto(?:[\s+_-]|%20)*sans/i.test(await read(file)), false, file)
  }
})

test('Spirit web fonts are scoped to the route and print uses a local Korean face', async () => {
  const [spiritSource, indexSource, printSource, sharedSource] = await Promise.all([
    read('./spirit-heritage.css'),
    read('../../index.html'),
    read('../components/admin/join/join-application-print.css'),
    read('./globals.css'),
  ])

  assert.equal((spiritSource.match(/@import\s+url\("https:\/\/fonts\.googleapis\.com\/css2\?/g) ?? []).length, 1)
  for (const family of ['Bodoni+Moda', 'Fraunces', 'Nanum+Brush+Script']) {
    assert.ok(spiritSource.includes(`family=${family}`), family)
    assert.ok(!indexSource.includes(`family=${family}`), family)
  }

  assert.doesNotMatch(printSource, /fonts\.googleapis\.com/)
  assert.match(printSource, /font-family: Arial, 'Malgun Gothic', 'Gothic A1', sans-serif;/)
  assert.match(sharedSource, /--font-sans-kr:\s*"Pretendard Variable", "Pretendard", "Gothic A1"/)
  assert.doesNotMatch(indexSource, /fonts\.googleapis\.com\/css2/)
  assert.match(sharedSource, /font-family: "Cormorant Garamond";\s*src: url\("\/fonts\/CormorantGaramond-Variable\.woff2"\)/)
  assert.match(sharedSource, /font-family: "Gowun Batang";\s*src: url\("\/fonts\/GowunBatang-Regular\.woff2"\)/)
  assert.match(spiritSource, /font-family: "Fraunces";\s*src: url\("\/fonts\/Fraunces-Black-Latin\.woff2"\)/)
  assert.match(spiritSource, /font-family: "Barlow Condensed";\s*src: url\("\/fonts\/BarlowCondensed-SemiBold-Latin\.woff2"\)/)
})

test('only the MOTET curve uses the original condensed lettering', async () => {
  const css = await read('./spirit-heritage.css')
  assert.match(css, /\.spirit-heritage__lineage-motet\s*\{[^}]*font-family: "Barlow Condensed"[^}]*font-size: 24px;\s*font-weight: 500;/)
  const selectors = [...css.matchAll(/([^{}]+)\{[^{}]*font-family:\s*"Barlow Condensed"/g)]
    .map(match => match[1].trim()).filter(selector => selector !== '@font-face')
  assert.deepEqual(selectors, ['.spirit-heritage__lineage-motet'])
})
