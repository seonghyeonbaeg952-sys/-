import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const vite = await createServer({
  configFile: false, appType: 'custom', cacheDir: 'node_modules/.vite-admin-management-test',
  logLevel: 'silent', server: { middlewareMode: true },
})
after(() => vite.close())

async function pageProps(name) {
  const page = `Admin${name}Page`
  const module = await vite.ssrLoadModule(`/src/pages/admin/${page}.tsx`)
  return module[page]().props
}

function checkFields({ fields, defaultValues }, retained, retired) {
  const names = new Set(fields.map(field => field.name))
  for (const key of retained) assert.ok(names.has(key), key)
  for (const key of retired) {
    assert.equal(names.has(key), false, key)
    assert.equal(key in defaultValues, false, key)
  }
}

test('갤러리 대분류와 앨범은 따로 편집하고 기존 카테고리 열로만 저장한다', async () => {
  const { AdminGalleryPage } = await vite.ssrLoadModule('/src/pages/admin/AdminGalleryPage.tsx')
  let page
  function GalleryFormProbe() {
    page = AdminGalleryPage().props
    return null
  }
  renderToStaticMarkup(createElement(GalleryFormProbe))
  checkFields(page, ['parent_category', 'category', 'title', 'image_url'], [])
  const original = { title: '합창', category: '제12회 정기연주회' }
  const initial = page.prepareInitialData(original)
  assert.equal(initial.parent_category, '')
  assert.deepEqual(page.preparePayload(initial), original)
  const parent = page.columns.find(column => column.header === '대분류')
  assert.equal(parent.render(original), '정기연주회')
  const edited = { ...initial, parent_category: '해외 공연' }
  const saved = page.preparePayload(edited)
  assert.ok(!('parent_category' in saved))
  assert.equal(parent.render(saved), '해외 공연')
  assert.deepEqual(page.prepareInitialData(saved), edited)
  assert.equal(page.preparePayload({ parent_category: null, category: null }).category, null)
})

test('소개 글은 실제 적용되는 위치만 새로 선택하고, 예전 위치의 글은 값을 유지할 수 있다', async () => {
  const { fields, validatePayload } = await pageProps('About')
  const options = fields.find(field => field.name === 'section_key').options.map(option => option.value)
  for (const key of ['foundation', 'education', 'activities', 'mission', 'spirit_hero', 'spirit_cta']) {
    assert.ok(options.includes(key))
  }
  for (const key of ['spirit_manifesto', 'spirit_motet', 'spirit_education', 'spirit_peace', 'home_spirit']) {
    const row = { section_key: key }
    assert.equal(options.includes(key), false)
    assert.ok(validatePayload(row, null))
    assert.equal(validatePayload(row, row), null)
  }
})

test('지휘자 소개는 본문과 대체 문구를 보존하며 사용하지 않는 항목에 기본값도 쓰지 않는다', async () => {
  const page = await pageProps('Conductor')
  const editor = page.children.find(child => child.props?.table === 'conductor')
  checkFields(editor.props, ['profile_summary', 'description', 'bio', 'current_roles', 'activity_images'], [
    'hero_quote', 'profile_highlight', 'education_items', 'career_items', 'awards_items',
    'philosophy_title', 'philosophy_quote', 'philosophy_body', 'teaching_principles',
    'message_title', 'message_body', 'message', 'is_featured',
  ])
})

test('단원 공개 범위, 반주자 목록의 역할과 후원 기록은 유지한다', async () => {
  checkFields(await pageProps('Members'), ['name_display_type', 'staff_role', 'is_visible'], ['description'])
  checkFields(await pageProps('Accompanist'), ['role', 'description', 'bio', 'message'], [])
  checkFields(await pageProps('Sponsors'),
    ['consent_public', 'is_visible', 'show_on_home', 'start_date', 'end_date', 'internal_notes'],
    ['show_on_footer', 'show_on_support'])
})

test('홈 사진과 영상은 실제로 사용하는 필드만 저장하고 옛 연결값을 덮어쓰지 않는다', async () => {
  const hero = await pageProps('HeroSlides')
  checkFields(hero, ['title', 'image_alt', 'image_url', 'display_order', 'is_visible', 'poster_only', 'mobile_image_url', 'poster_href'], [
    'subtitle', 'description', 'primary_cta_label', 'primary_cta_href', 'secondary_cta_label', 'secondary_cta_href',
  ])
  assert.ok(!hero.columns.some(column => ['primary_cta_label', 'subtitle'].includes(column.value)))
  const video = await pageProps('Videos')
  checkFields(video, ['title', 'youtube_id', 'youtube_url', 'thumbnail_url', 'description', 'display_order', 'is_visible'], ['related_concert_id'])
  assert.equal('related_concert_id' in video.preparePayload({ title: '예시' }), false)
})

test('포스터 전용 입력은 켰을 때만 활성화되고 저장된 모바일 이미지와 입단지원서 링크를 유지한다', async () => {
  const page = await pageProps('HeroSlides')
  const { AdminRecordForm } = await vite.ssrLoadModule('/src/components/admin/AdminRecordForm.tsx')
  const render = initialData => renderToStaticMarkup(createElement(AdminRecordForm, {
    fields: page.fields, defaultValues: page.defaultValues, initialData, onSubmit: async () => true,
  }))
  const original = { title: '모집', image_url: 'https://example.org/hero.png', is_visible: true }
  const poster = {
    ...original, poster_only: true, mobile_image_url: 'https://example.org/mobile.png',
    poster_href: '/join?section=contact#application',
  }
  assert.equal(page.defaultValues.poster_only, false)
  const column = page.columns.find(item => item.header === '표시 방식')
  assert.equal(column.render(original), '사진과 소개 문구')
  assert.equal(column.render(poster), '포스터만 표시')
  assert.equal((render(original).match(/<fieldset[^>]*disabled=""[^>]*hidden=""/g) ?? []).length, 2)
  const html = render(poster)
  assert.doesNotMatch(html, /<fieldset[^>]*hidden=/)
  assert.match(html, /세로 9:16/)
  assert.ok(html.includes(poster.mobile_image_url))
  assert.ok(html.includes(poster.poster_href))
  const control = page.fields.find(field => field.name === 'poster_href')
  let link
  const fields = control.renderControl({ id: 'poster', value: '', onChange: next => { link = next } })
  const shortcut = fields.props.children.find(node => node.props.children === '입단지원서 주소 넣기')
  assert.equal(shortcut.props.type, 'button')
  shortcut.props.onClick()
  assert.equal(link, poster.poster_href)
  assert.deepEqual(page.preparePayload(poster, null), poster)
  // Never overwrite saved mobile/link settings on a switch back to a photo.
  assert.deepEqual(page.preparePayload({ ...poster, poster_only: false }, poster), { ...original, poster_only: false })
  assert.deepEqual(page.preparePayload({ ...poster, poster_only: false }, null), original)
  assert.deepEqual(page.preparePayload({ ...poster, poster_only: false }, original), original)
})

test('포스터는 기본 이미지가 필요하고 모바일 이미지와 연결 주소는 안전한 값만 선택 등록한다', async () => {
  const { validateFields, preparePayload } = await pageProps('HeroSlides')
  const poster = { poster_only: true, image_url: 'https://example.org/poster.png' }
  assert.deepEqual(validateFields({ poster_only: false, image_url: '', poster_href: 'javascript:bad()' }), {})
  assert.deepEqual(validateFields(poster), {})
  assert.deepEqual(validateFields({ ...poster, image_url: '/images/hero/hero-01.svg' }), {})
  assert.ok(validateFields({ ...poster, image_url: '/images/../illegal' }).image_url)
  assert.ok(validateFields({ poster_only: true }).image_url)
  assert.ok(validateFields({ ...poster, mobile_image_url: 'data:text/html,no' }).mobile_image_url)
  for (const poster_href of ['javascript:bad()', '//example.org/poster', '/bad%0A', 'https://user:pass@example.org/']) {
    assert.ok(validateFields({ ...poster, poster_href }).poster_href, poster_href)
  }
  assert.equal(preparePayload({ ...poster, poster_href: '' }, null).poster_href, null)
  assert.equal(preparePayload({ ...poster, poster_href: '  /join  ' }, null).poster_href, '/join')
})
