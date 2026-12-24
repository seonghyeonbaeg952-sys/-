import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

const vite = await createServer({
  configFile: false, appType: 'custom', logLevel: 'silent',
  cacheDir: 'node_modules/.vite-home-notice-line-test',
  server: { middlewareMode: true },
})
after(() => vite.close())
const { HomeNoticeLine } = await vite.ssrLoadModule('/src/components/home/HomeNoticeLine.tsx')
const { SampleLanguageContext } = await vite.ssrLoadModule('/src/features/sample-language/useSampleLanguage.ts')
const { translateEnglish } = await vite.ssrLoadModule('/src/features/sample-language/englishRegistry.ts')

const notice = { id: 'public', title: '연습 일정', created_at: '2026-01-12', is_visible: true, is_important: false }
const hidden = { ...notice, id: 'private', title: '비공개', is_visible: false, is_important: true }

function render(notices, english = false) {
  let line = createElement(HomeNoticeLine, { notices })
  if (english) line = createElement(SampleLanguageContext, { value: {
    enabled: true, isSample: false, language: 'en', translate: translateEnglish,
    href: path => path + '?lang=en',
  } }, line)
  return renderToStaticMarkup(createElement(MemoryRouter, null, line))
}

test('the home shortcut only shows the first visible, titled notice in the ordered home feed', () => {
  const pinned = { ...notice, id: 'priority', title: '오디션 안내', is_important: true }
  const html = render([hidden, { ...pinned, title: ' ' }, pinned, notice])
  assert.match(html, /중요 공지/)
  assert.match(html, /오디션 안내/)
  assert.match(html, /href="\/notices\/priority"/)
  assert.match(html, /href="\/notices"/)
  assert.doesNotMatch(html, /private|비공개|연습 일정/)
  assert.equal(render([hidden]), '')
  assert.equal(render([]), '')
})

test('ordinary notices retain the full title, link, language and date in English', () => {
  const title = '서울모테트청소년합창단 연습 공지 '.repeat(15).trim()
  const html = render([{ ...notice, title }], true)
  assert.match(html, /Notices/)
  assert.match(html, /<strong lang="ko">/)
  assert.ok(html.includes(title))
  assert.match(html, /href="\/notices\/public\?lang=en"/)
  assert.match(html, /href="\/notices\?lang=en"/)
  assert.match(html, /12 Jan 2026/)
})
