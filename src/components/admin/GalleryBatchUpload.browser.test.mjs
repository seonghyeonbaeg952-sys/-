import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { createServer } from 'vite'

const browserModule = process.env.SMYC_PLAYWRIGHT_MODULE
const fixture = `<!doctype html><html lang="ko"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<title>갤러리 관리</title><body><div id="root"></div><script type="module">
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
  'sampleContentApi': `export async function loadEnglishContentStates() { return { data: {}, error: null } }`,
  'useCrudList': `import { useState } from 'react'
  export function useCrudList({ loadCollection, table }) {
    const [rows, setRows] = useState(() => table === 'gallery' && loadCollection ? [...window.photos] : [])
    return { rows, pageIndex: 0, isLoading: false, isMutating: false, error: null,
      reload: () => { window.refreshes++; setRows([...window.photos]) } }
  }`,
  'galleryBatchEdit': `export async function updateGalleryCategories(photos, destination) {
    window.saves.push({ids:photos.map(photo => photo.id), destination})
    await new Promise(resolve => setTimeout(resolve, 150))
    const savedIds = [], failures = []
    for (const photo of photos) {
      if (photo.id === '4' && window.saves.length === 1) {
        failures.push({id:photo.id,error:'연결을 확인해 주세요.'})
      } else {
        savedIds.push(photo.id)
        const index = window.photos.findIndex(row => row.id === photo.id)
        window.photos[index] = {...photo, category:JSON.stringify({collection:destination.parent,album:destination.album})}
      }
    }
    return { savedIds, failures }
  }`,
  'galleryUploadOptions': `export async function loadGalleryRows() { return { data:window.photos,error:null } }
  export async function loadGalleryUploadOptions() {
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

async function galleryPage(t, photos = []) {
  const vite = await createServer({
    logLevel: 'error', envDir: false, cacheDir: 'node_modules/.vite-gallery-batch-browser',
    server: { host: '127.0.0.1', port: 0 },
    plugins: [{
      name: 'gallery-batch-browser-fixture', enforce: 'pre',
      resolveId(source, importer) {
        const key = source.split('/').at(-1)
        if (key === 'sampleContentApi' && !importer?.endsWith('AdminCrudListPage.tsx')) return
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
  page.on('console', msg => { if (['error','warning'].includes(msg.type())) errors.push(msg.text()) })
  await page.addInitScript(photos => { window.photos = photos }, photos)
  await page.route('**/*', route => route.request().url().startsWith(base) && route.request().method() === 'GET' ? route.continue() : route.abort())
  await page.goto(base + 'gallery-batch-test')
  const button = name => page.getByRole('button', { name, exact: true })
  const open = button('사진 여러 장 등록')
  await open.waitFor({ timeout: 30000 }).catch(error => { throw new Error(errors.join('; ') || error.message) })
  assert.equal(await page.title(), '갤러리 관리')
  assert.equal(page.url(), base + 'gallery-batch-test')
  assert.equal(await page.locator('vite-error-overlay').count(), 0)
  page.setDefaultTimeout(8000)
  return { button, open, errors, page }
}

test('gallery batch selects multiple photos and applies common settings, retrying only failed rows', { skip: !browserModule }, async t => {
  const { button, open, errors, page } = await galleryPage(t)
  await button('새 항목 추가').click()
  await page.getByRole('dialog', { name: '갤러리 관리 추가' }).waitFor()
  await page.keyboard.press('Escape')
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    assert.ok(await open.evaluate(el => el.getBoundingClientRect().right <= innerWidth))
  }
  await open.click()
  await page.getByLabel('기존 앨범에서 선택').selectOption({ label: '정기연주회 / 제12회 정기연주회' })
  assert.equal(await page.getByRole('dialog').getByLabel('대분류').inputValue(), '정기연주회')
  assert.equal(await page.getByLabel('앨범 이름').inputValue(), '제12회 정기연주회')
  await page.locator('.gallery-batch summary').click()
  await page.getByLabel('촬영일', { exact: true }).fill('2026-12-21')
  await page.locator('.gallery-batch summary').click()
  await page.getByRole('checkbox', {name:'등록한 사진을 홈페이지에 공개'}).uncheck()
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
  await page.getByRole('dialog').getByLabel('대분류').fill('새 분류')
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

test('existing photos stay selected across pages and searches, only unfinished moves retry', { skip: !browserModule }, async t => {
  const previews = ['choir-performance', 'singing-together', 'choir-rehearsal', 'singing-together', 'choir-rehearsal']
  const photos = ['무대 인사', '공연 준비', '무대 리허설', '단체 사진', '겨울 연습'].map((title, index) => ({
    id: String(index + 1), title, image_url: '/images/spirit/tour-2025/' + previews[index] + '.webp',
    is_visible: index !== 3, category: index < 3 ? '공연 모음' : null, display_order: index + 1,
  }))
  photos.splice(3, 0, ...Array.from({length:22}, (_, i) => ({
    ...photos[1], id:'other-' + i, title:'가을 공연 ' + (i + 1), display_order: i + 4,
  })))
  const { button, errors, page } = await galleryPage(t, photos)
  const edit = button('대분류·앨범 변경')
  const all = page.getByRole('checkbox', {name:'이 페이지 전체 선택'})
  const first = page.getByRole('checkbox', {name:/무대 인사 사진 선택/})
  const dialog = page.getByRole('dialog')
  const search = page.getByRole('searchbox')
  const tools = page.locator('.gallery-selection')
  assert.ok(await edit.isDisabled())
  await first.focus()
  await page.keyboard.press('Space')
  assert.ok(await all.evaluate(el => el.indeterminate))
  await all.check()
  await tools.getByText('25장 선택').waitFor()
  await button('전체 해제').click()
  await search.fill('무대')
  await page.getByText('1페이지 · 2개 표시', {exact:false}).waitFor()
  await all.check()
  await search.clear()
  await page.getByText('1페이지 · 25개 표시', {exact:false}).waitFor()
  await edit.click()
  await page.keyboard.press('Escape')
  assert.ok(await first.isChecked())
  assert.equal(await page.evaluate(() => window.saves.length), 0)
  await button('다음').click()
  await tools.getByText(/목록 밖 2장 포함/).waitFor()
  await page.locator('.gallery-choice:visible label').first().click()
  await tools.getByText('3장 선택').waitFor()
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: width > 700 ? 900 : 760 })
    await tools.evaluate(el => el.scrollIntoView({block:'start', behavior:'instant'}))
    await page.evaluate(() => document.fonts.ready)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'list ' + width)
    if (process.env.SMYC_GALLERY_QA) await page.screenshot({ path: process.env.SMYC_GALLERY_QA + '-selection-' + width + '.png' })
    await edit.click()
    await dialog.getByText(/단체 사진 · 비공개/).waitFor()
    await dialog.getByLabel('기존 앨범에서 선택').selectOption({label:'정기연주회 / 제12회 정기연주회'})
    assert.equal(await dialog.evaluate(el => el.scrollWidth - el.clientWidth), 0, 'dialog ' + width)
    assert.ok(await button('3장 변경하기').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight), 'footer ' + width)
    await dialog.locator('img').evaluateAll(images => Promise.all(images.map(img => img.decode())))
    if (process.env.SMYC_GALLERY_QA) await page.screenshot({ path: process.env.SMYC_GALLERY_QA + '-change-' + width + '.png' })
    if (width !== 320) await button('취소').click()
  }
  await button('2번 사진 제외').click()
  await dialog.locator('form').evaluate(form => { form.requestSubmit(); form.requestSubmit() })
  await dialog.getByText('연결을 확인해 주세요.').waitFor()
  assert.equal(await dialog.locator('li').count(), 1)
  await button('1장 다시 시도').click()
  await dialog.getByText('사진 2장을 변경했습니다.').waitFor()
  await button('완료').click()
  assert.ok(await edit.isDisabled())
  assert.ok(await tools.getByRole('status').evaluate(el => el === document.activeElement))
  assert.deepEqual(await page.evaluate(() => window.saves.map(call => call.ids)), [['1','4'], ['4']])
  assert.equal(await page.evaluate(() => window.photos.find(row => row.id === '4').is_visible), false)
  await page.getByText('제12회 정기연주회', {exact:true}).filter({visible:true}).waitFor()
  await button('이전').click()
  await first.focus()
  await page.keyboard.press('Space')
  await edit.click()
  assert.equal(await dialog.getByLabel('앨범 이름').inputValue(), '제12회 정기연주회', await dialog.innerText())
  assert.ok(await button('1장 변경하기').isDisabled(), await dialog.innerText())
  await dialog.getByLabel('대분류').fill('  ')
  await dialog.getByLabel('앨범 이름').fill('봄 음악회')
  assert.ok(await button('1장 변경하기').isDisabled())
  await dialog.getByLabel('대분류').fill(' 기획 공연 ')
  await button('1장 변경하기').click()
  await button('완료').click()
  assert.deepEqual(await page.evaluate(() => window.saves.at(-1)), {ids:['1'],destination:{parent:'기획 공연',album:'봄 음악회'}})
  assert.equal(await page.evaluate(() => window.refreshes), 3)
  assert.deepEqual(errors, [])
})

test('gallery collection and album controls find later photos, preserve selection and support grid editing', {skip: !browserModule}, async t => {
  const photos = Array.from({length:31}, (_, index) => ({
    id: String(index + 1), title: index === 30 ? '피날레' : '공연 사진 ' + (index + 1),
    category: JSON.stringify({
      collection: index < 26 ? '해외 공연' : '정기연주회',
      album: index < 29 ? '겨울 음악회' : '제12회 정기연주회',
    }),
    image_url: '/images/spirit/tour-2025/' + ['choir-performance','singing-together','choir-rehearsal'][index % 3] + '.webp',
    display_order: index, is_visible: index !== 30,
  }))
  const { page, button, errors } = await galleryPage(t, photos)
  const parent = page.getByRole('combobox', {name:'대분류', exact:true})
  const album = page.getByRole('combobox', {name:'앨범', exact:true})
  const grid = page.getByRole('list', {name:'갤러리 사진'})
  await button('다음').click()
  await page.getByText(/2페이지 · 6개 표시/).waitFor()
  await parent.selectOption('정기연주회')
  await page.getByText(/1페이지 · 5개 표시/).waitFor()
  await button('사진 보기').click()
  assert.equal(await grid.locator('li').count(), 5)
  await album.selectOption({label:'겨울 음악회 (3장)'})
  assert.equal(await grid.locator('li').count(), 3)
  await page.getByRole('checkbox',{name:'이 페이지 전체 선택'}).check()
  await album.selectOption({label:'제12회 정기연주회 (2장)'})
  await grid.getByText(/비공개/).waitFor()
  await grid.locator('.gallery-catalog-grid__photo label').last().click()
  await page.getByText('4장 선택', {exact:true}).waitFor()
  for (const width of [1440,768,390,320]) {
    await page.setViewportSize({width, height:width > 700 ? 900 : 780})
    await page.locator('.gallery-catalog').evaluate(el => window.scrollTo({top:scrollY+el.getBoundingClientRect().top-12,behavior:'instant'}))
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'catalog ' + width)
    if (process.env.SMYC_GALLERY_QA) await page.screenshot({ path:process.env.SMYC_GALLERY_QA+'-grid-'+width+'.png' })
  }
  await page.getByRole('searchbox').fill('피날레')
  assert.equal(await grid.locator('li').count(), 1)
  await grid.getByRole('button',{name:'수정'}).click()
  assert.equal(await page.getByRole('dialog').locator('input[name="title"]').inputValue(), '피날레')
  await page.keyboard.press('Escape')
  await page.getByRole('searchbox').fill('검색 결과 없음')
  await page.getByText(/조건에 맞는 사진이 없습니다/).waitFor()
  await button('필터 초기화').click()
  assert.equal(await grid.locator('li').count(), 25)
  await button('목록 보기').click()
  await page.getByText('4장 선택', {exact:true}).waitFor()
  await button('대분류·앨범 변경').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('기존 앨범에서 선택').selectOption({label:'정기연주회 / 제12회 정기연주회'})
  await button('4장 변경하기').click()
  await button('완료').click()
  await parent.selectOption('정기연주회')
  await album.selectOption({label:'제12회 정기연주회 (5장)'})
  await page.getByText(/1페이지 · 5개 표시/).waitFor()
  assert.deepEqual(errors, [])
})
