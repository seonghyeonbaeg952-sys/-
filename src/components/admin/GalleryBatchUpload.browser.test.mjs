import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { createServer } from 'vite'

const browserModule = process.env.SMYC_PLAYWRIGHT_MODULE
const fixture = `<!doctype html><html lang="ko"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body><div id="root"></div><script type="module">
import React from 'react'
import { createRoot } from 'react-dom/client'
import '/src/styles/globals.css'
import '/src/styles/admin-workspace.css'
import { MemoryRouter } from 'react-router'
import { AdminGalleryPage } from '/src/pages/admin/AdminGalleryPage.tsx'
window.saves = []
window.refreshes = 0
createRoot(document.getElementById('root')).render(React.createElement(React.StrictMode, null,
  React.createElement(MemoryRouter, null, React.createElement('main', { className: 'admin-shell admin-workspace' },
    React.createElement(AdminGalleryPage)))))
</script></body></html>`

const mocks = {
  'useCrudList': `export function useCrudList() {
    return { rows: [], pageIndex: 0, isLoading: false, isMutating: false, error: null,
      reload: () => window.refreshes++ }
  }`,
  'galleryUploadOptions': `export async function loadGalleryUploadOptions() {
    return { data: { albums: [{parent:'정기연주회',album:'제12회 정기연주회'}],nextOrder:15 }, error:null }
  }`,
  'galleryBatchUpload': `export async function uploadGalleryPhoto({ file, displayOrder, settings, onStage, receipt }) {
    window.saves.push({name:file.name, displayOrder, settings, retried:!!receipt})
    onStage('uploading')
    await new Promise(resolve => setTimeout(resolve, 80))
    onStage('saving')
    if(file.name === '두 번째.jpg' && !receipt) return {data:null,error:'저장 실패',receipt:{ id:'pending' }}
    return {data:{id: String(displayOrder)},error:null}
  }`,
}

test('gallery batch selects multiple photos and applies common settings, retrying only failed rows', { skip: !browserModule }, async t => {
  const vite = await createServer({
    logLevel: 'error', envDir: false, cacheDir: 'node_modules/.vite-gallery-batch-browser',
    server: { host: '127.0.0.1', port: 0 },
    plugins: [{
      name: 'gallery-batch-browser-fixture', enforce: 'pre',
      resolveId(source) {
        const key = source.split('/').at(-1)
        if (Object.hasOwn(mocks, key)) return '\0mock:' + key
      },
      load(id) { if (id.startsWith('\0mock:')) return mocks[id.slice(6)] },
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (req.url !== '/gallery-batch-test') return next()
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
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const base = vite.resolvedUrls.local[0]
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', route => route.request().url().startsWith(base) && route.request().method() === 'GET' ? route.continue() : route.abort())
  await page.goto(base + 'gallery-batch-test')
  const button = name => page.getByRole('button', { name, exact: true })
  const open = button('사진 여러 장 등록')
  await open.waitFor({ timeout: 30000 }).catch(error => { throw new Error(errors.join('; ') || error.message) })
  page.setDefaultTimeout(8000)
  await button('새 항목 추가').click()
  await page.getByRole('dialog', { name: '갤러리 관리 추가' }).waitFor()
  await page.keyboard.press('Escape')
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    assert.ok(await open.evaluate(el => el.getBoundingClientRect().right <= innerWidth))
  }
  await open.click()
  await page.getByLabel('기존 앨범에서 선택').selectOption({ label: '정기연주회 / 제12회 정기연주회' })
  assert.equal(await page.getByLabel('대분류').inputValue(), '정기연주회')
  assert.equal(await page.getByLabel('앨범 이름').inputValue(), '제12회 정기연주회')
  await page.locator('.gallery-batch summary').click()
  await page.getByLabel('촬영일', { exact: true }).fill('2026-12-21')
  await page.locator('.gallery-batch summary').click()
  await page.getByRole('checkbox').uncheck()
  if (process.env.SMYC_GALLERY_QA) await page.screenshot({ path: process.env.SMYC_GALLERY_QA + '-start.png' })
  const buffer = await readFile('public/images/admin-help/gallery.jpg')
  const photo = name => ({ name, mimeType: 'image/jpeg', buffer })
  const input = page.locator('.gallery-batch input[type=file]')
  await input.setInputFiles([photo('첫 번째.jpg'), photo('두 번째.jpg'), photo('세 번째.jpg'),
    { name: '문서.pdf', mimeType: 'application/pdf', buffer: Buffer.from('PDF') }])
  await page.getByText('선택에서 제외된 파일 1개').waitFor()
  await page.locator('.gallery-batch__drop').evaluate(el => {
    const dataTransfer = new DataTransfer()
    const file = new File(['image'], '드롭.jpg', { type: 'image/jpeg' })
    dataTransfer.items.add(file)
    dataTransfer.items.add(file)
    el.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }))
  })
  await page.getByText(/이미 선택한 사진입니다/).waitFor()
  await button('드롭.jpg 선택 취소').click()
  assert.equal(await page.locator('.gallery-batch li').count(), 3)
  await button('세 번째.jpg 위로 이동').click()
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: width > 700 ? 900 : 760 })
    const overflow = await page.getByRole('dialog').evaluate(el => el.scrollWidth - el.clientWidth)
    assert.equal(overflow, 0, String(width))
    if (process.env.SMYC_GALLERY_QA) await page.screenshot({ path: process.env.SMYC_GALLERY_QA + '-' + width + '.png' })
  }
  await page.locator('.gallery-batch').evaluate(form => {
    form.requestSubmit()
    form.requestSubmit()
  })
  await button('실패한 1장 다시 시도').click()
  await page.getByText('3장 모두 등록했습니다.').waitFor()
  const saves = await page.evaluate(() => window.saves)
  assert.deepEqual(saves.map(row => [row.name, row.displayOrder, row.retried]), [
    ['첫 번째.jpg', 15, false], ['세 번째.jpg', 16, false], ['두 번째.jpg', 17, false], ['두 번째.jpg', 17, true],
  ])
  assert.ok(saves.every(({settings}) => settings.parent === '정기연주회' && settings.album === '제12회 정기연주회' && !settings.isVisible))
  assert.ok(saves.every(({ settings }) => settings.takenAt === '2026-12-21'))
  assert.equal(await page.evaluate(() => window.refreshes), 2)
  await button('완료').click()
  assert.ok(await open.evaluate(el => document.activeElement === el))
  await open.click()
  await page.getByLabel('대분류').fill('새 분류')
  await page.getByLabel('앨범 이름').fill('새 앨범')
  await input.setInputFiles([photo('연습.jpg'), photo('무대.jpg')])
  await button('무대.jpg 선택 취소').click()
  await button('사진 1장 등록').click()
  await button('완료').waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  const last = await page.evaluate(() => window.saves.at(-1))
  assert.equal(last.settings.parent, '새 분류')
  assert.equal(last.settings.album, '새 앨범')
  assert.equal(last.settings.isVisible, true)
  assert.deepEqual(errors, [])
})
