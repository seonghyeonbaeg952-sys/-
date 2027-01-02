import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { compileFunction } from 'node:vm'
import ts from 'typescript'

const jsx = createRequire(import.meta.url)('react/jsx-runtime')
async function compile(path) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  })
  const run = compileFunction(outputText, ['exports', 'require', 'URL'], { filename: path })
  return (imports = {}, urls = URL) => {
    const exports = {}
    run(exports, name => imports[name] ?? assert.fail('Unexpected dependency: ' + name), urls)
    return exports
  }
}

const resources = (await compile('../../lib/noticeResources.ts'))()
const { validateImageFile } = (await compile('../../lib/storage.ts'))({ './auth': {} })
const loadField = await compile('./StagedImageField.tsx')
const loadPreviews = await compile('./StagedImageFieldPreview.ts')
const popupLink = (await compile('../../lib/popupNoticeLink.ts'))({ './noticeResources': resources })
const loadPopup = await compile('../home/PopupNoticePanel.tsx')
const popupPanel = language => loadPopup({
  'react/jsx-runtime': jsx,
  '../../features/sample-language/useSampleLanguage': { useSampleLanguage: () => ({ language }) },
  '../../lib/noticeResources': resources,
  '../../lib/popupNoticeLink': popupLink,
  '../common/Button': { Button: 'Button' },
  '../common/OptimizedImage': { OptimizedImage: 'Image' },
  '../common/TransitionLink': { TransitionLink: 'TransitionLink' },
  '../site-editor/useSiteEditor': { useSiteEditor: () => ({ copy: (_page, _key, original) => original }) },
  './PopupNoticePanel.css': {},
})
const { PopupNoticePanel } = popupPanel('ko')

test('only the live English 2027 poster gets the translated programme', () => {
  const { PopupNoticePanel: english } = popupPanel('en')
  const popup = { title: '2027 단원 모집', image_url: '/images/popups/smyc-recruitment-2027.png', button_label: '입단신청', button_href: '/join?section=contact#application' }
  const onClose = () => {}
  const live = english({ popup, onClose })
  const programme = find(live, node => typeof node.type === 'function')
  assert.equal(programme.props.title, '2027 Auditions')
  assert.ok(find(live, node => node.props['aria-label'] === 'Move popup'))
  assert.equal(find(live, node => node.type === 'Button').props.children, 'Apply now')
  for (const version of [english({ popup }), PopupNoticePanel({ popup, onClose }), english({ popup: { ...popup, image_url: '/images/custom.png' }, onClose })]) {
    assert.ok(find(version, node => node.type === 'Image'))
  }
})
const loadForm = await compile('./AdminRecordForm.tsx')
const uploaded = 'https://example.org/popups/published.png'
const image = name => new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], name, { type: 'image/png' })

// Exercise the form's own submit lock and the field's real imperative ref together.
// Each component gets its own persistent hook slots, including effect cleanup.
function hooks() {
  const slots = [], cleanups = []
  let cursor = 0
  return {
    reset() { cursor = 0 },
    unmount() { cleanups.forEach(cleanup => cleanup?.()) },
    useId: () => 'popup',
    useMemo: callback => callback(),
    useImperativeHandle: (ref, create) => ref(create()),
    useRef(value) { return slots[cursor++] ??= { current: value } },
    useState(initial) {
      const key = cursor++
      if (!(key in slots)) slots[key] = initial
      return [slots[key], value => { slots[key] = typeof value === 'function' ? value(slots[key]) : value }]
    },
    useEffect(callback, dependencies) {
      const key = cursor++
      if (!slots[key] || dependencies.some((value, i) => value !== slots[key][i])) {
        cleanups[key]?.()
        cleanups[key] = callback()
        slots[key] = dependencies
      }
    },
  }
}

function find(tree, predicate) {
  if (!tree?.props) return
  if (predicate(tree)) return tree
  for (const child of [tree.props.children].flat(Infinity)) {
    const match = find(child, predicate)
    if (match) return match
  }
}

test('changing poster mode keeps the mobile selection but never saves hidden values or abandons an upload', async () => {
  const react = hooks(), saves = []
  const { AdminRecordForm } = loadForm({
    react, 'react/jsx-runtime': jsx, '../../lib/cms': { cleanPayload: payload => payload }, '../../lib/intakeModel': {},
    '../common/Button': { Button: 'Button' }, './AdminFormField': {}, './AdminSwitch': { AdminSwitch: 'Switch' },
    './ImageUploader': { ImageUploader: 'Uploader' }, './StagedImageField': {}, './AdminSelect': {}, './AdminTextarea': {},
  })
  const props = {
    fields: [
      { name: 'poster_only', type: 'switch', label: '포스터만 표시' },
      { name: 'mobile_image_url', type: 'image', label: '모바일 포스터', showWhen: values => values.poster_only },
    ],
    initialData: { poster_only: true, mobile_image_url: uploaded },
    onSubmit: async payload => { saves.push({ ...payload }); return true },
  }
  function render() {
    react.reset()
    return AdminRecordForm(props)
  }
  const toggle = checked => find(render(), node => node.type === 'Switch').props.onChange(checked)
  const mobile = () => find(render(), node => node.type === 'Uploader').props
  const submit = () => render().props.onSubmit({ preventDefault() {} })
  mobile().onUploadStateChange('selected')
  await submit()
  assert.equal(saves.length, 0)
  toggle(false)
  await submit()
  assert.deepEqual(saves, [{ poster_only: false }])
  toggle(true)
  assert.equal(mobile().value, uploaded)
  mobile().onUploadStateChange('uploading')
  toggle(false)
  await submit()
  assert.equal(saves.length, 1)
  mobile().onChange('https://example.org/updated.png')
  mobile().onUploadStateChange('uploaded')
  toggle(true)
  await submit()
  assert.deepEqual(saves[1], { poster_only: true, mobile_image_url: 'https://example.org/updated.png' })
})

function popup(original = '', save = async () => true) {
  const formHooks = hooks(), fieldHooks = hooks()
  const writes = [], payloads = [], revoked = [], dirty = []
  const common = {
    'react/jsx-runtime': jsx, '../common/Button': { Button: 'Button' }, './AdminFormField': { AdminFormField: 'Text' },
  }
  let response = { data: { publicUrl: uploaded }, error: null }
  const previews = loadPreviews({}, { createObjectURL: file => 'blob:' + file.name, revokeObjectURL: url => revoked.push(url) })
  const field = loadField({
    ...common, react: fieldHooks, '../../lib/noticeResources': resources,
    './StagedImageFieldPreview': previews,
    '../../lib/storage': { validateImageFile, uploadImage: async request => { writes.push(request); return response } },
  })
  const { AdminRecordForm } = loadForm({
    ...common, react: formHooks, './StagedImageField': field,
    '../../lib/cms': { cleanPayload: payload => ({ ...payload }) },
    '../../lib/intakeModel': {}, './ImageUploader': {}, './AdminSelect': {}, './AdminSwitch': {}, './AdminTextarea': {},
  })
  let form, control
  const props = {
    fields: [{ name: 'image_url', type: 'image', uploadOnSave: true, label: '팝업 사진', folder: 'popups' }],
    initialData: { image_url: original },
    onDirtyChange: changed => dirty.push(changed),
    onSubmit: async payload => { payloads.push(payload); return save() },
  }
  const input = () => find(control, node => node.props.type === 'file').props
  function render() {
    formHooks.reset()
    fieldHooks.reset()
    form = AdminRecordForm(props)
    control = field.StagedImageField(find(form, node => node.type === field.StagedImageField).props)
  }
  render()
  return {
    writes, payloads, revoked, dirty, input, render, previews,
    unmount: fieldHooks.unmount,
    respond(next) { response = next },
    preview: () => find(control, node => node.type === 'img')?.props.src,
    alert: () => find(control, node => node.props.role === 'alert')?.props,
    select(file) {
      const target = { files: [file], value: file.name }
      input().onChange({ target })
      assert.equal(target.value, '')
      render()
    },
    drop(...files) { control.props.onDrop({ preventDefault() {}, dataTransfer: { files } }); render() },
    click(label) { find(control, node => node.type === 'Button' && node.props.children === label).props.onClick(); render() },
    url(value) { find(control, node => node.type === 'Text').props.onChange({ target: { value } }); render() },
    submit: () => form.props.onSubmit({ preventDefault() {} }),
  }
}

test('popup panels allow live selections only in preview and share the published image and CTA rules', () => {
  const form = popup()
  const render = (image_url, button_href, preview) => {
    const tree = PopupNoticePanel({
      popup: { image_url, button_href, title: '안내', button_label: '바로가기' },
      stagedImage: form.previews.stagedImagePreview(image_url), onClose: preview ? undefined : () => {},
    })
    return [find(tree, node => node.type === 'Image')?.props.src, Boolean(find(tree, node => node.type === 'Button'))]
  }
  for (const preview of [true, false]) {
    assert.deepEqual(render('blob:unknown', '/notices/%0A', preview), [undefined, false])
    assert.deepEqual(render('/images/../logo.png', 'tel:invalid', preview), [undefined, false])
    assert.deepEqual(render(' HTTP://EXAMPLE.ORG/logo.jpg ', '/notices/a', preview), ['http://example.org/logo.jpg', true])
  }
  form.select(image('chosen.png'))
  const selected = form.preview()
  assert.deepEqual(render(selected, '', true), [selected, false])
  assert.deepEqual(render(selected, '', false), [undefined, false])
  form.unmount()
  assert.deepEqual(render(selected, '', true), [undefined, false])
})

test('published popup poster and button both lead to the application, previews and invalid links remain inert', () => {
  const href = '/join?section=contact#application'
  const popup = { title: '단원 모집', button_label: '입단신청', image_url: '/images/popups/recruitment.png', button_href: href }
  const onClose = () => {}
  const live = PopupNoticePanel({ popup, onClose })
  const imageLink = find(live, node => node.type === 'TransitionLink')
  assert.equal(imageLink.props.to, href)
  assert.equal(imageLink.props.children.props.children, popup.button_label)
  assert.equal(imageLink.props.onClick, onClose)
  assert.equal(find(live, node => node.type === 'Button').props.href, href)
  for (const tree of [PopupNoticePanel({popup}), PopupNoticePanel({popup: {...popup, button_href:'javascript:void(0)'}, onClose})]) {
    assert.equal(find(tree, node => node.type === 'TransitionLink' || node.type === 'a'), undefined)
  }
})

test('compact mobile posters show the image, CTA and dismissal immediately while notices retain their copy', async () => {
  const popup = { title: '단원 모집', button_label: '입단신청', image_url: '/images/poster.png', button_href: '/join?section=contact#application' }
  const onClose = () => {}
  const onDismissToday = () => {}
  const poster = PopupNoticePanel({ popup, onClose, onDismissToday })
  assert.match(poster.props.className, /popup-notice--poster/)
  assert.equal(find(poster, node => 'aria-expanded' in node.props), undefined)
  const photo = find(poster, node => node.type === 'Image')
  assert.equal(photo.props.src, popup.image_url)
  assert.equal(photo.props.loading, 'eager')
  assert.equal(photo.props.objectFit, 'contain')
  assert.equal(find(photo, node => node.type === 'TransitionLink').props.to, popup.button_href)
  const actions = find(poster, node => node.props.className === 'popup-notice__actions')
  assert.equal(find(actions, node => node.type === 'Button').props.href, popup.button_href)
  const dismiss = find(actions, node => node.props.onClick === onDismissToday)
  assert.equal(find(dismiss, node => node.props.className === 'popup-label-full').props.children, '오늘 하루 보지 않기')
  assert.equal(find(dismiss, node => node.props.className === 'popup-label-short').props.children, '오늘은 보지 않기')
  assert.equal(find(poster, node => node.props['aria-label'] === '팝업 닫기').props.onClick, onClose)
  const css = await readFile(new URL('../home/PopupNoticePanel.css', import.meta.url), 'utf8')
  assert.doesNotMatch(css, /popup-notice__toggle|data-expanded/)
  assert.doesNotMatch(css, /\.popup-notice__(?:image|dismiss)\b[^{}]*\{[^}]*display:\s*none/)
  const message = PopupNoticePanel({ popup: {...popup, content:'공지 본문'}, onClose, onDismissToday })
  assert.doesNotMatch(message.props.className, /popup-notice--poster/)
  assert.ok(find(message, node => node.props?.children === '공지 본문'))
  assert.equal(find(message, node => 'aria-expanded' in node.props), undefined)
})

test('floating popups never move the hero or use document offsets when dragged', async () => {
  const css = await readFile(new URL('../home/PopupNoticePanel.css', import.meta.url), 'utf8')
  const movement = await readFile(new URL('../home/popupMovement.ts', import.meta.url), 'utf8')
  assert.match(css, /\.popup-notice-dialog\s*\{\s*position:\s*fixed/)
  assert.doesNotMatch(css, /\.home-(?:hero|quick-action)/)
  assert.doesNotMatch(movement, /window\.scroll[XY]/)
})

test('only the linked recruitment artwork uses the enlarged poster layout', () => {
  const popup = {
    title: '2027 단원 모집', image_url: '/images/popups/smyc-recruitment-2027.png',
    button_label: '입단신청', button_href: '/join?section=contact#application',
  }
  const enlarged = (changes = {}) => PopupNoticePanel({ popup: { ...popup, ...changes } }).props['data-recruitment-poster']
  assert.equal(enlarged(), true)
  assert.equal(enlarged({ image_url: '/images/another-poster.png' }), undefined)
  assert.equal(enlarged({ content: '별도 공지 본문' }), undefined)
  assert.equal(enlarged({ button_href: '' }), undefined)
})

test('choosing and replacing photos stages previews only; restoring the original revokes both', async () => {
  const original = 'https://example.org/old.png'
  const form = popup(original)
  form.select(image('사진 1.png'))
  assert.equal(form.preview(), 'blob:사진 1.png')
  assert.equal(form.dirty.at(-1), true)
  form.drop(image('new.png'))
  assert.equal(form.preview(), 'blob:new.png')
  assert.deepEqual(form.revoked, ['blob:사진 1.png'])
  form.click('원래 사진으로')
  assert.equal(form.preview(), original)
  assert.equal(form.dirty.at(-1), false)
  assert.deepEqual(form.revoked, ['blob:사진 1.png', 'blob:new.png'])
  await form.submit()
  assert.deepEqual(form.payloads, [{ image_url: original }])
  assert.deepEqual(form.writes, [])
})

test('a new popup can cancel a staged photo or remove an existing photo without uploading', async () => {
  for (const [initial, action] of [['', '선택 취소'], ['/images/original.jpg', '사진 제거']]) {
    const form = popup(initial)
    form.select(image('cancel.png'))
    form.click(action)
    assert.equal(form.preview(), undefined)
    assert.equal(form.dirty.at(-1), Boolean(initial))
    await form.submit()
    assert.deepEqual(form.revoked, ['blob:cancel.png'])
    assert.deepEqual(form.payloads, [{ image_url: null }])
    assert.deepEqual(form.writes, [])
  }
})

test('invalid replacements, multiple drops and invalid URLs are announced and block submission', async () => {
  const form = popup()
  form.drop(image('one.png'), image('two.png'))
  assert.match(form.alert().children, /한 장/)
  form.select(image('wrong.jpg'))
  assert.equal(form.input()['aria-invalid'], true)
  assert.ok(form.input()['aria-describedby'].split(' ').includes(form.alert().id))
  await form.submit()
  form.url('javascript:void(0)')
  await form.submit()
  assert.equal(form.preview(), undefined)
  assert.deepEqual(form.payloads, [])
  assert.deepEqual(form.writes, [])
  form.url('/images/popup.jpg')
  await form.submit()
  assert.deepEqual(form.payloads, [{ image_url: '/images/popup.jpg' }])
})

test('two immediate submits upload once, lock selection and persist only the completed URL', async () => {
  const form = popup()
  const file = image('popup.png')
  form.select(file)
  let finish
  form.respond(new Promise(resolve => { finish = resolve }))
  const first = form.submit(), second = form.submit()
  form.render()
  assert.equal(form.input().disabled, true)
  form.drop(image('blocked.png'))
  assert.equal(form.preview(), 'blob:popup.png')
  assert.deepEqual(form.writes, [{ file, folder: 'popups' }])
  assert.deepEqual(form.payloads, [])
  finish({ data: { publicUrl: uploaded }, error: null })
  await Promise.all([first, second])
  form.render()
  assert.ok(!form.input().disabled)
  assert.deepEqual(form.payloads, [{ image_url: uploaded }])
  assert.equal(form.dirty.at(-1), false)
  form.unmount()
  assert.deepEqual(form.revoked, ['blob:popup.png'])
})

test('failed uploads keep the staged preview and can retry without selecting the file again', async () => {
  const form = popup()
  const file = image('retry.png')
  form.select(file)
  form.respond({ data: null, error: '네트워크 오류' })
  await form.submit()
  form.render()
  assert.equal(form.preview(), 'blob:retry.png')
  assert.match(form.alert().children, /네트워크/)
  assert.deepEqual(form.payloads, [])
  form.respond({ data: { publicUrl: uploaded }, error: null })
  await form.submit()
  assert.equal(form.writes.length, 2)
  assert.deepEqual(form.payloads, [{ image_url: uploaded }])
})

test('a bad storage URL never reaches the popup save handler', async () => {
  const form = popup()
  form.select(image('popup.png'))
  for (const publicUrl of ['blob:temporary', 'javascript:void(0)', '']) {
    form.respond({ data: { publicUrl }, error: null })
    await form.submit()
    form.render()
    assert.match(form.alert().children, /주소/)
  }
  assert.deepEqual(form.payloads, [])
})

test('retrying a record save reuses an already uploaded public URL', async () => {
  const responses = [false, true]
  const form = popup('', async () => responses.shift())
  form.select(image('reusable.png'))
  await form.submit()
  form.render()
  assert.equal(form.dirty.at(-1), true)
  await form.submit()
  form.render()
  assert.equal(form.writes.length, 1)
  assert.deepEqual(form.payloads, [{ image_url: uploaded }, { image_url: uploaded }])
  assert.equal(form.dirty.at(-1), false)
})
