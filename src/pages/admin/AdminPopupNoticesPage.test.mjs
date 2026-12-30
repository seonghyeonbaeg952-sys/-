import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const require = createRequire(import.meta.url)
const paths = {
  page: './AdminPopupNoticesPage.tsx',
  AdminPopupControls: './AdminPopupControls.tsx',
  noticeViewModel: '../../components/notices/noticeViewModel.ts',
  publicSearch: '../../utils/publicSearch.ts',
  list: '../../components/admin/AdminCrudListPage.tsx',
  form: '../../components/admin/AdminRecordForm.tsx',
  field: '../../components/admin/AdminFormField.tsx',
  guidance: '../../features/sample-language/sampleContentGuidance.ts',
}
const code = file => ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText
const sources = Object.fromEntries(Object.entries(paths).map(([name, file]) => [name, code(file)]))

function harness(initialData = null, notices = []) {
  const writes = [], focused = [], cache = {}
  let current, list, form
  const react = {
    createElement: require('react').createElement,
    useId: () => 'popup-form',
    useState(initial) {
      const slot = current.cursor++, state = current.slots
      if (!(slot in state)) state[slot] = typeof initial === 'function' ? initial() : initial
      return [state[slot], next => { state[slot] = typeof next === 'function' ? next(state[slot]) : next }]
    },
    useRef(initial) { const slot = current.cursor++; return current.slots[slot] ??= { current: initial } },
    useMemo: fn => fn(), useCallback: fn => fn, useEffect() {},
  }
  const crud = {
    rows: initialData ? [initialData] : [], isLoading: false, isMutating: false, error: null,
    message: null, pageIndex: 0, hasNextPage: false,
    createItem: async payload => { writes.push({ operation: 'create', payload }); return { data: { id: 'created' }, error: null } },
    updateItem: async (id, payload) => { writes.push({ operation: 'update', id, payload }); return { data: { id }, error: null } },
    reload() {}, previousPage() {}, nextPage() {},
  }
  const imports = {
    react, 'react/jsx-runtime': require('react/jsx-runtime'),
    '../../hooks/useCrudList': { useCrudList: () => crud },
    '../../hooks/usePublicData': { useNoticesData: () => ({ data: notices, error: null, isLoading: false }) },
    '../../hooks/useDebouncedValue': { useDebouncedValue: value => value },
    '../../hooks/useUnsavedChangesGuard': { useUnsavedChangesGuard() {} },
    '../../lib/cms': { cleanPayload: payload => Object.fromEntries(Object.entries(payload).filter(([, value]) => value !== undefined)), getRecordTitle: row => row.title },
    '../../lib/intakeModel': { isSignaturePng: () => false },
    '../../utils/classNames': { classNames: (...values) => values.filter(Boolean).join(' ') },
  }
  function load(name) {
    if (cache[name]) return cache[name]
    const exports = {}
    cache[name] = exports
    vm.runInNewContext(sources[name] ?? code(`../../lib/${name}.ts`), {
      exports, URL, TextDecoder, window: { requestAnimationFrame: fn => fn() },
      document: { getElementById: id => ({ focus: () => focused.push(id) }) },
      require: path => {
        if (path in imports) return imports[path]
        const component = path.slice(path.lastIndexOf('/') + 1)
        if (component === 'AdminCrudListPage') return load('list')
        if (component === 'AdminRecordForm') return load('form')
        if (component === 'AdminFormField') return load('field')
        if (['AdminPopupControls', 'noticeViewModel', 'publicSearch'].includes(component)) return load(component)
        if (['popupNoticeDates', 'popupNoticeLink', 'noticeResources'].includes(component)) return load(component)
        if (component === 'sampleContentGuidance') return load('guidance')
        if (component === 'sampleContentModel') return { isSampleContentResource: resource => resource === 'popup_notices' }
        if (component === 'sampleContentApi') return { loadEnglishContentStates: async () => ({ data: {}, error: null }) }
        return { [component]: component }
      },
    })
    return exports
  }
  function find(predicate, node) {
    if (!node || typeof node !== 'object') return []
    return [predicate(node) ? node : null, ...[node.props?.children ?? null].flat(Infinity)
      .flatMap(child => find(predicate, child))].filter(Boolean)
  }
  function render(instance) { current = instance; current.cursor = 0; instance.tree = instance.component(instance.props); return instance.tree }
  const page = load('page').AdminPopupNoticesPage()
  list = { component: page.type, props: page.props, slots: [] }
  render(list)
  if (initialData) find(node => node.type === 'AdminTable', list.tree)[0].props.onEdit(initialData)
  else {
    const actions = find(node => node.type === 'AdminPageTitle', list.tree)[0].props.action
    find(node => node.type === 'Button' && node.props.children === '새 항목 추가', actions)[0].props.onClick()
  }
  render(list)
  const recordForm = find(node => node.type === load('form').AdminRecordForm, list.tree)[0]
  form = { component: recordForm.type, props: recordForm.props, slots: [] }
  render(form)
  return {
    writes, focused,
    noticePicker() {
      const control = find(node => node.props?.id === 'popup-form-button_href', form.tree)[0]
      const field = control.props.renderControl(control.props)
      const picker = find(node => node.type === 'AdminSelect', field.type(field.props))[0]
      return {
        options: picker.props.options.map(option => option.value),
        select(value) { picker.props.onChange({ currentTarget: { value } }); render(form) },
      }
    },
    editLink(values) {
      const control = find(node => node.props?.id === 'popup-form-button_href', form.tree)[0]
      control.props.onChangeFields(values)
      render(form)
    },
    change(name, value) { find(node => node.props?.name === name, form.tree)[0].props.onChange({ target: { value } }); render(form) },
    field(name) {
      const field = find(node => node.props?.name === name, form.tree)[0]
      return { props: field.props, tree: field.type(field.props) }
    },
    async submit() { await form.tree.props.onSubmit({ preventDefault() {} }); render(form); render(list) },
    find,
  }
}

test('reversed popup dates stop create and update before persistence and identify the end field', async () => {
  for (const row of [null, { id: 'existing-popup', title: '기존 팝업', starts_on: '2026-09-18', ends_on: '2026-09-20' }]) {
    const h = harness(row)
    h.change('title', '공연 안내')
    h.change('starts_on', '2026-09-18')
    h.change('ends_on', '2026-09-17')
    await h.submit()
    assert.equal(h.writes.length, 0, 'invalid date ranges must not reach Supabase')
    const end = h.field('ends_on')
    assert.match(end.props.error, /종료일.*시작일/)
    assert.equal(end.props.value, '2026-09-17', 'a rejected attempt must keep the entered date')
    const input = h.find(node => node.type === 'input', end.tree)[0]
    assert.equal(input.props['aria-invalid'], true)
    assert.ok(input.props['aria-describedby'].includes('popup-form-ends_on-error'))
    assert.equal(h.focused.at(-1), 'popup-form-ends_on')
  }
})

test('correcting either boundary clears the displayed date-range error and saves the chosen dates', async () => {
  const h = harness()
  h.change('title', '공연 안내')
  h.change('starts_on', '2026-09-18'); h.change('ends_on', '2026-09-17')
  await h.submit()
  assert.equal(h.writes.length, 0)
  h.change('starts_on', '2026-09-17')
  assert.equal(h.field('ends_on').props.error, undefined)
  await h.submit()
  assert.equal(h.writes.length, 1)
  assert.equal(h.writes[0].payload.starts_on, '2026-09-17')
  assert.equal(h.writes[0].payload.ends_on, '2026-09-17')
})

test('same-day, ordered and open popup periods preserve date-only values and nullable endpoints', async () => {
  for (const [start, end, expectedStart, expectedEnd] of [
    ['2026-09-17', '2026-09-17', '2026-09-17', '2026-09-17'],
    ['2026-12-31', '2027-01-01', '2026-12-31', '2027-01-01'],
    ['', '2026-09-17', null, '2026-09-17'],
    ['2026-09-17', '', '2026-09-17', null],
    ['', '', null, null],
    ['2028-02-29', '2028-03-01', '2028-02-29', '2028-03-01'],
  ]) {
    const h = harness({ id: 'existing-popup', title: '기간 안내', starts_on: '2026-01-01', ends_on: '2026-12-31' })
    h.change('starts_on', start); h.change('ends_on', end)
    await h.submit()
    assert.equal(h.writes.length, 1)
    assert.equal(h.writes[0].operation, 'update')
    assert.equal(h.writes[0].payload.starts_on, expectedStart)
    assert.equal(h.writes[0].payload.ends_on, expectedEnd)
  }
})

test('malformed calendar dates do not become open popup boundaries or silently roll into another month', async () => {
  for (const field of ['starts_on', 'ends_on']) {
    for (const value of ['2026-02-29', '2026-09-31', '2026-13-01', '0000-01-01', '2026-9-1', '2026-09-17T00:00:00Z', 'invalid']) {
      const h = harness()
      h.change('title', '공연 안내'); h.change(field, value)
      await h.submit()
      assert.equal(h.writes.length, 0, `${field}: ${value}`)
      assert.ok(h.field(field).props.error)
      assert.equal(h.field(field).props.value, value)
    }
  }
})

test('a linked notice submits its summary and destination together and never saves unsafe URLs', async () => {
  const draft = { title: '공연 공지', content: '첫 문장', button_label: '공지사항 보기' }
  for (const href of ['/notices/a', '#news', 'https://example.org/read?id=2', 'tel:0212341234', 'mailto:hello@example.org?subject=Hello%20there']) {
    const h = harness()
    h.editLink({ ...draft, button_href: href })
    await h.submit()
    assert.equal(h.writes.length, 1)
    for (const [key, value] of Object.entries(draft)) assert.equal(h.writes[0].payload[key], value)
    assert.equal(h.writes[0].payload.button_href, href)
  }
  for (const href of ['', '//untrusted.invalid', '/\\untrusted.invalid', 'javascript:alert(1)', 'data:text/html,x', 'https://user@host.invalid',
    '\t/notices/a', '/notices/a\n', '/notices/a\u007f', '/notices/%0A', '/notices/a b', 'tel:invalid', 'mailto:hello@example.org%0D', 'https://example.org/\u202e']) {
    const h = harness()
    h.editLink({ ...draft, button_href: href })
    await h.submit()
    assert.equal(h.writes.length, 0)
    assert.equal(h.focused.at(-1), 'popup-form-button_href')
  }
})

test('a missing button label blocks a link-only popup while a plain message still works', async () => {
  const h = harness()
  h.editLink({ title: '안내', button_href: '/notices', button_label: '' })
  await h.submit()
  assert.equal(h.writes.length, 0)
  assert.equal(h.focused.at(-1), 'popup-form-button_label')
  h.editLink({ button_href: '' })
  await h.submit()
  assert.equal(h.writes.length, 1)
})

test('choosing another published notice updates copied text but never overwrites a manually edited title', async () => {
  const row = {
    id: 'spring', is_visible: true, created_at: '2026-05-01', title: '봄 소식',
    summary: '공연 안내 요약', content: '노출하지 않을 원문',
  }
  const h = harness(null, [
    row, { ...row, is_visible: false, id: 'private' },
    { ...row, id: 'summer', title: '여름 소식', summary: '', content: '긴 문장 '.repeat(200) },
  ])
  const picker = h.noticePicker()
  assert.deepEqual([...picker.options], ['', '/notices/spring', '/notices/summer'])
  picker.select('/notices/spring')
  assert.equal(h.field('title').props.value, row.title)
  assert.equal(h.field('button_label').props.value, '공지사항 보기')
  h.change('title', '관리자가 직접 수정한 제목')
  h.noticePicker().select('/notices/summer')
  await h.submit()
  assert.equal(h.writes.length, 1)
  const { title, content, button_href } = h.writes[0].payload
  assert.equal(title, '관리자가 직접 수정한 제목')
  assert.equal(button_href, '/notices/summer')
  assert.match(content, /^긴 문장 .*…$/)
  assert.ok(content.length <= 111)
})
