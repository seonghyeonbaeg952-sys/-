import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'

const browserModule = process.env.SMYC_PLAYWRIGHT_MODULE
const fixture = `<!doctype html><html lang="ko"><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
</head><body><div id="root"></div><script type="module">
import { createElement as h, StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '/src/styles/globals.css'
import '/src/styles/admin-workspace.css'
import { AdminModal } from '/src/components/admin/AdminModal.tsx'
import { AdminRecordForm } from '/src/components/admin/AdminRecordForm.tsx'
import { NoticeEditor } from '/src/components/admin/NoticeEditor.tsx'
import { NoticePhotoDrafts } from '/src/components/admin/noticeArticleDraft.ts'
import { NoticeArticle } from '/src/components/notices/NoticeArticle.tsx'
import { publicNoticeArticle } from '/src/lib/noticeArticle.ts'
const photos = new NoticePhotoDrafts()
const fields = [{ name:'title', label:'제목', type:'text', fullWidth:true },
  { name:'content', label:'내용', type:'custom', fullWidth:true,
    renderControl: props => h(NoticeEditor, { ...props, photos }) }]
function Fixture() {
  const [saved, save] = useState({ title:'정기연주회 안내', content:'' })
  const [open, toggle] = useState(true)
  return open ? h(AdminModal, { isOpen:true, onClose:()=>toggle(false), title:'공지사항 관리 수정' },
    h(AdminRecordForm, { fields, initialData:saved, stickyActions:true, onCancel:()=>toggle(false),
      onSubmit:async data => {
        save({...data, content:await photos.prepare(data.content, false)})
        toggle(false)
        return true
      } })) : h('main', null, h('button', { onClick:()=>toggle(true) }, '수정'),
        publicNoticeArticle(saved.content) ? h(NoticeArticle, { article:publicNoticeArticle(saved.content) }) : saved.content)
}
createRoot(document.getElementById('root')).render(h(StrictMode, null, h(Fixture)))
</script></body></html>`

test('notice editing, preview and re-opening a saved article use the same formatting', { skip: !browserModule }, async t => {
  const vite = await createServer({
    logLevel: 'error', cacheDir: 'node_modules/.vite-notice-test',
    server: { host: '127.0.0.1', port: 0 },
    plugins: [{
      name: 'local-notice-test',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (req.url !== '/notice-test') return next()
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(await server.transformIndexHtml(req.url, fixture))
        })
      },
    }],
  })
  t.after(() => vite.close())
  await vite.listen()
  const { chromium } = await import(browserModule)
  const browser = await chromium.launch({ executablePath: process.env.SMYC_PLAYWRIGHT_EXECUTABLE })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const base = vite.resolvedUrls.local[0]
  await page.route('**/*', route =>
    route.request().url().startsWith(base) && route.request().method() === 'GET' ? route.continue() : route.abort())
  await page.goto(base + 'notice-test')
  const editor = page.getByRole('textbox', { name: '공지 본문', exact: true })
  const button = name => page.getByRole('button', { name, exact: true })
  const select = name => page.getByRole('combobox', { name, exact: true })
  await editor.waitFor({ timeout: 30000 }).catch(error => { throw new Error(errors.join('; ') || error.message) })
  page.setDefaultTimeout(6000)
  await editor.click()
  // Korean IME composition must survive intervening form renders without duplicate characters.
  const ime = await page.context().newCDPSession(page)
  for (const text of ['ㄱ', '고', '공']) {
    await ime.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length })
  }
  await ime.send('Input.insertText', { text: '공' })
  await ime.detach()
  await page.keyboard.insertText('연 안내')
  assert.equal(await editor.innerText(), '공연 안내')
  await page.keyboard.press('Control+a')
  await button('굵게').click()
  await button('밑줄').click()
  await select('글자 크기').selectOption('24')
  await select('글자 색').selectOption('#184c89')
  await button('가운데 정렬').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await button('왼쪽 정렬').click()
  await page.keyboard.insertText('연주회 당일')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.insertText('입장 안내')
  await page.keyboard.press('Enter')
  await button('번호 목록').click()
  await page.keyboard.insertText('입장권 확인')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('좌석 확인')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await button('링크').click()
  await page.getByLabel('버튼 문구').fill('예매 안내')
  await page.getByLabel('연결 주소').fill('javascript:void(0)')
  await button('삽입').click()
  assert.match(await page.getByRole('alert').innerText(), /https/)
  await page.getByLabel('연결 주소').fill('https://example.org/')
  await button('삽입').click()
  await editor.locator('[data-notice-object=link]').waitFor()
  await button('실행 취소').click()
  assert.equal(await editor.locator('[data-notice-object]').count(), 0)
  await button('다시 실행').click()
  await button('미리보기').click()
  for (const stage of ['preview', 'saved']) {
    const article = page.locator(stage === 'preview' ? '.notice-compose__paper .notice-article' : 'main .notice-article')
    const heading = article.locator('[data-align=center] strong')
    assert.equal(await heading.innerText(), '공연 안내')
    assert.deepEqual(await heading.evaluate(el => [getComputedStyle(el).color, getComputedStyle(el).fontSize]), ['rgb(24, 76, 137)', '24px'])
    assert.equal(await article.locator('u').first().innerText(), '공연 안내')
    assert.match(await article.innerText(), /연주회 당일\n입장 안내/)
    assert.deepEqual(await article.locator('ol li').allTextContents(), ['입장권 확인', '좌석 확인'])
    assert.equal(await article.locator('a').getAttribute('href'), 'https://example.org/')
    if (stage === 'preview') {
      await button('편집으로').click()
      await button('저장').click()
    }
  }
  await button('수정').click()
  assert.equal(await editor.locator('strong').first().innerText(), '공연 안내')
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 880 })
    if (width === 390) await button('더보기').click()
    assert.ok(await page.locator('.notice-compose__workspace').evaluate(el =>
      el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth), 'overflow ' + width)
  }
  await page.setViewportSize({ width: 1440, height: 950 })
  await editor.locator('[data-notice-object=link]').click()
  await page.getByLabel('버튼 문구').fill('새 예매 안내')
  await button('수정').click()
  assert.match(await editor.innerText(), /새 예매 안내/)
  await button('사진').click()
  await page.getByLabel('사진 선택', { exact: true }).setInputFiles('public/images/brand/qa-smyc-symbol-on-ivory.png')
  await button('삽입').click()
  assert.match(await page.getByRole('alert').innerText(), /대체 텍스트/)
  await page.getByLabel('대체 텍스트 (필수)').fill('합창단 로고')
  await button('삽입').click()
  await editor.getByAltText('합창단 로고').click()
  await button('사진 삭제').click()
  assert.equal(await editor.locator('img').count(), 0)
  await button('실행 취소').click()
  await editor.getByAltText('합창단 로고').waitFor()
  await button('미리보기').click()
  await page.locator('.notice-compose__paper').getByAltText('합창단 로고').waitFor()
  assert.deepEqual(errors, [])
})
