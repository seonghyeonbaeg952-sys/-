import assert from 'node:assert/strict'
import { after, test } from 'node:test'

import { createServer } from 'vite'

const concertFixtureKey = '__smyc_public_concert_fixture__'
const vite = await createServer({
  appType: 'custom',
  configFile: false,
  envDir: false,
  logLevel: 'silent',
  root: process.cwd(),
  server: { middlewareMode: true },
  plugins: [{
    name: 'public-concert-test-transport',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === './auth' && importer?.replaceAll('\\', '/').endsWith('/src/lib/publicData.ts')) {
        return '\0public-concert-test-auth'
      }
    },
    load(id) {
      if (id === '\0public-concert-test-auth') {
        return `export const SUPABASE_SETUP_MESSAGE = 'test'; export const getSupabaseClientSafe = () => ({ data: globalThis.${concertFixtureKey}, error: null });`
      }
    },
  }],
})
const publicData = await vite.ssrLoadModule('/src/lib/publicData.ts')
const publicDataHooks = await vite.ssrLoadModule('/src/hooks/usePublicData.ts')

after(async () => {
  delete globalThis[concertFixtureKey]
  await vite.close()
})

const ticketOpensAt = '2026-11-23T02:00:00+00:00'
const concertRow = {
  id: 'concert-1',
  title: '공개 공연',
  category: 'regular',
  concert_date: '2026-12-21',
  is_visible: true,
  status: 'upcoming',
  ticket_url: 'https://example.com/concert',
}

function stubConcertQueries(error = null, source = concertRow) {
  const calls = []
  globalThis[concertFixtureKey] = {
    from(table) {
      assert.equal(table, 'concerts')
      const queryCalls = []
      calls.push(queryCalls)
      const query = {
        select(columns) { queryCalls.push(['select', columns]); return query },
        eq(...args) { queryCalls.push(['eq', ...args]); return query },
        gte(...args) { queryCalls.push(['gte', ...args]); return query },
        neq(...args) { queryCalls.push(['neq', ...args]); return query },
        order(...args) { queryCalls.push(['order', ...args]); return query },
        limit(...args) { queryCalls.push(['limit', ...args]); return query },
        maybeSingle() { queryCalls.push(['maybeSingle']); return query },
        then(resolve, reject) {
          const includesTicketTime = queryCalls[0][1].split(',').includes('ticket_opens_at')
          const row = includesTicketTime ? { ...source, ticket_opens_at: ticketOpensAt } : source
          const result = includesTicketTime && error
            ? { data: null, error }
            : { data: queryCalls.at(-1)[0] === 'maybeSingle' ? row : [row], error: null }
          return Promise.resolve(result).then(resolve, reject)
        },
      }
      return query
    },
  }
  return calls
}

test('exposes the booking start timestamp from public concert list and detail', async () => {
  const calls = stubConcertQueries()
  const list = await publicData.getPublicConcerts()
  const detail = await publicData.getPublicConcertById(concertRow.id)

  assert.equal(list.data[0].ticket_opens_at, ticketOpensAt)
  assert.equal(detail.data.ticket_opens_at, ticketOpensAt)
  assert.equal(list.data[0].ticket_url, concertRow.ticket_url)
  assert.equal(detail.data.ticket_url, concertRow.ticket_url)
  assert.equal(calls.length, 2)
})

test('keeps formatted performer biographies together and supports single-line cast lists', async () => {
  for (const [performers, expected] of [
    ['지휘자 김형수\r\n약력\r\n  \r\n피아노 길주향\r\n약력', ['지휘자 김형수\n약력', '피아노 길주향\n약력']],
    ['지휘자 김형수\n피아노 길주향', ['지휘자 김형수', '피아노 길주향']],
  ]) {
    stubConcertQueries(null, { ...concertRow, performers })
    const result = await publicData.getPublicConcertById(concertRow.id)
    assert.deepEqual(result.data.performers, expected)
  }
})

test('repeats the same visible concert queries without the booking start column on the older schema', async () => {
  const options = { upcomingOnly: true, fromDate: '2026-12-01', limit: 2 }
  for (const error of [
    { code: '42703', message: 'column concerts.ticket_opens_at does not exist' },
    { code: 'PGRST204', message: "Could not find the 'ticket_opens_at' column of 'concerts' in the schema cache" },
  ]) {
    const calls = stubConcertQueries(error)
    const list = await publicData.getPublicConcerts(options)
    const detail = await publicData.getPublicConcertById(concertRow.id)

    assert.equal(list.data[0].ticket_opens_at, null)
    assert.equal(detail.data.ticket_opens_at, null)
    assert.equal(detail.data.ticket_url, concertRow.ticket_url)
    assert.equal(calls.length, 4)
    assert.deepEqual(calls[1].slice(1), [
      ['eq', 'is_visible', true],
      ['gte', 'concert_date', options.fromDate],
      ['neq', 'status', 'canceled'],
      ['order', 'concert_date', { ascending: true }],
      ['order', 'created_at', { ascending: false }],
      ['limit', options.limit],
    ])
    assert.deepEqual(calls[3].slice(1), [
      ['eq', 'id', concertRow.id],
      ['eq', 'is_visible', true],
      ['maybeSingle'],
    ])
    assert.deepEqual(calls[0].slice(1), calls[1].slice(1))
    assert.deepEqual(calls[2].slice(1), calls[3].slice(1))
  }
})

test('does not hide unrelated concert read errors by falling back to the legacy fields', async () => {
  for (const error of [
    { code: '42501', message: 'permission denied for column ticket_opens_at' },
    { code: '42703', message: 'column concerts.concert_time does not exist' },
  ]) {
    const calls = stubConcertQueries(error)
    const list = await publicData.getPublicConcerts()
    const detail = await publicData.getPublicConcertById(concertRow.id)

    assert.equal(list.data, null)
    assert.ok(list.error)
    assert.equal(detail.data, null)
    assert.ok(detail.error)
    assert.equal(calls.length, 2)
  }
})

const noticeArticle = (importantUntil = '') => 'SMYC_NOTICE_V1:' + JSON.stringify({
  summary: '  행사 요약  ', importantUntil,
  blocks: [
    { type: 'heading', text: '음악회' },
    { type: 'paragraph', text: '방문 **안내**' },
    { type: 'image', url: 'https://example.org/cover.jpg', alt: '공연장', caption: '무대 전경' },
    { type: 'link', text: '프로그램 보기', url: 'https://example.org/program' },
    { type: 'link', text: '제외할 링크', url: 'javascript:void(0)' },
  ],
})

function noticeRow(id, date, overrides = {}) {
  return {
    id, title: id, category: 'concert', created_at: date, updated_at: date,
    content: '원문 그대로', is_visible: true, is_important: false, ...overrides,
  }
}

// Model Supabase's projection and filtering; fixtures arrive in the requested server order.
function stubNoticeQueries(rows, extendedError = null) {
  const calls = []
  globalThis[concertFixtureKey] = {
    from(table) {
      assert.equal(table, 'notices')
      const call = { filters: [], order: [] }
      calls.push(call)
      const query = {
        select(columns) { call.columns = columns.split(','); return query },
        eq(key, value) { call.filters.push([key, value]); return query },
        order(key, options) { call.order.push([key, options.ascending]); return query },
        limit(value) { call.limit = value; return query },
        maybeSingle() { call.single = true; return query },
        then(resolve, reject) {
          const filtered = rows.filter(row => call.filters.every(([key, value]) => row[key] === value))
          const projected = filtered.slice(0, call.limit).map(row =>
            Object.fromEntries(call.columns.map(key => [key, row[key]])),
          )
          const result = extendedError && call.columns.includes('attachments')
            ? failure(extendedError)
            : success(call.single ? projected[0] ?? null : projected)
          return Promise.resolve(result).then(resolve, reject)
        },
      }
      return query
    },
  }
  return calls
}

test('expired notices lose priority and the home page recovers the missing third public result', async () => {
  const rows = [
    noticeRow('hidden', '2026-11-01', { is_visible: false, is_important: true }),
    noticeRow('expired', '2024-02-01', { is_important: true, content: noticeArticle('2001-01-01') }),
    noticeRow('active', '2024-01-01', { is_important: true, content: noticeArticle(publicData.getSeoulDateString()) }),
    noticeRow('latest', '2026-01-01'),
    noticeRow('next', '2025-01-01'),
  ]
  const calls = stubNoticeQueries(rows)
  const list = await publicData.getPublicNotices()
  const home = await publicData.getPublicNotices({ limit: 3 })
  assert.deepEqual(list.data.map(row => row.id), ['active', 'latest', 'next', 'expired'])
  assert.deepEqual(list.data.map(row => row.is_important), [true, false, false, false])
  assert.deepEqual(home.data.map(row => row.id), ['active', 'latest', 'next'])
  assert.deepEqual(calls.map(call => call.limit), [undefined, 3, undefined])
  for (const call of calls) {
    assert.deepEqual(call.filters, [['is_visible', true]])
    assert.deepEqual(call.order, [['is_important', false], ['created_at', false]])
  }
  const normal = stubNoticeQueries(rows.filter(row => row.id !== 'expired'))
  const fresh = await publicData.getPublicNotices({ limit: 3 })
  assert.deepEqual(fresh.data.map(row => row.id), ['active', 'latest', 'next'])
  assert.equal(normal.length, 1)
})

test('public notices preserve legacy text and expose safe article text, summary and resources on both routes', async () => {
  const path = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/YWJj.pdf'
  const article = noticeRow('story', '2026-01-02', {
    content: noticeArticle(), external_url: 'https://example.org/more', attachments: [path, path, 'bad'],
  })
  stubNoticeQueries([article, noticeRow('plain', '2026-01-01')])
  const list = await publicData.getPublicNotices()
  const detail = await publicData.getPublicNoticeById('story')
  assert.deepEqual(detail.data, list.data[0])
  assert.equal(detail.data.summary, '행사 요약')
  assert.equal(detail.data.content, '음악회\n\n방문 안내\n\n무대 전경\n\n프로그램 보기')
  assert.deepEqual(detail.data.article.blocks.map(block => block.type), ['heading', 'paragraph', 'image', 'link'])
  assert.deepEqual(detail.data.attachments, [path])
  assert.equal(detail.data.external_url, article.external_url)
  assert.equal(list.data[1].content, '원문 그대로')
  assert.equal(list.data[1].article, undefined)
})

test('missing attachment fields retry the same public list and detail constraints on legacy schemas', async () => {
  for (const error of [
    { code: '42703', message: 'column notices.external_url does not exist' },
    { code: 'PGRST204', message: "Could not find the 'attachments' column of 'notices' in the schema cache" },
  ]) {
    const calls = stubNoticeQueries([
      noticeRow('hidden', '2026-02-02', { is_visible: false }),
      noticeRow('show', '2026-01-01', { external_url: 'https://example.org' }),
    ], error)
    const list = await publicData.getPublicNotices()
    const detail = await publicData.getPublicNoticeById('hidden')
    assert.deepEqual(list.data.map(row => row.id), ['show'])
    assert.equal(list.data[0].external_url, undefined)
    assert.deepEqual(detail, success(null))
    assert.equal(calls.length, 4)
    assert.deepEqual(calls[1].filters, [['is_visible', true]])
    assert.deepEqual(calls[3].filters, [['id', 'hidden'], ['is_visible', true]])
    for (const i of [0, 2]) {
      assert.deepEqual(calls[i], { ...calls[i + 1], columns: [...calls[i + 1].columns, 'external_url', 'attachments'] })
    }
  }
})

test('permission failures and unrelated missing notice columns are never masked by a retry', async () => {
  for (const error of [
    { code: '42501', message: 'permission denied for column attachments' },
    { code: '42703', message: 'column notices.content does not exist' },
  ]) {
    const calls = stubNoticeQueries([], error)
    const list = await publicData.getPublicNotices()
    const detail = await publicData.getPublicNoticeById('story')
    assert.ok(list.error && detail.error)
    assert.equal(list.data, null)
    assert.equal(detail.data, null)
    assert.equal(calls.length, 2)
  }
})

function createConcert({
  date,
  id,
  isVisible = true,
  status = 'scheduled',
}) {
  return {
    apply_url: '',
    category: 'regular',
    created_at: '',
    date,
    description: '',
    id,
    is_visible: isVisible,
    location: '',
    performers: [],
    poster_url: '',
    program: [],
    status,
    ticket_url: '',
    time: '',
    title: id,
    updated_at: '',
  }
}

function success(data) {
  return { data, error: null }
}

function failure(error) {
  return { data: null, error }
}

// Simulate an over-complete transport response so we test both the request
// projection and what components actually receive. No live tables are queried.
function stubPublicReads(rows, queryError = () => null, memberError = null) {
  const calls = []
  function from(table) {
    const call = { table, filters: [], order: [] }
    calls.push(call)
    const query = {
      select(columns) { call.fields = columns.split(','); return query },
      eq(...filter) { call.filters.push(filter); return query },
      order(key, options) { call.order.push([key, options.ascending]); return query },
      limit(value) { call.limit = value; return query },
      maybeSingle() { call.single = true; return query },
      then(resolve, reject) {
        const error = queryError(call)
        const records = rows[table] ?? []
        return Promise.resolve(error ? failure(error) : success(call.single ? records[0] ?? null : records))
          .then(resolve, reject)
      },
    }
    return query
  }
  globalThis[concertFixtureKey] = {
    from,
    rpc(name) {
      if (name === 'get_public_members') return memberError ? failure(memberError) : success([])
      assert.equal(name, 'get_public_sponsors')
      return from(name)
    },
  }
  return calls
}

test('public hero slides expose only active poster settings and safe destinations', async () => {
  const poster = {
    id: 'poster', title: '2027 단원 모집', is_visible: true, image_url: '/images/hero/wide.png',
    poster_only: true, mobile_image_url: '/images/hero/portrait.png', poster_href: '/join?section=contact#application',
  }
  const calls = stubPublicReads({ hero_slides: [
    poster,
    { ...poster, id: 'standard', poster_only: false },
    { ...poster, id: 'bad-link', poster_href: 'javascript:alert(1)', mobile_image_url: '//example.org/invalid' },
    { ...poster, id: 'hidden', is_visible: false },
  ] })
  const { data, error } = await publicData.getPublicHeroSlides()
  assert.equal(error, null)
  assert.deepEqual(calls[0].filters, [['is_visible', true]])
  for (const key of ['poster_only', 'mobile_image_url', 'poster_href']) assert.ok(calls[0].fields.includes(key))
  assert.deepEqual(data.map(row => [row.id, row.poster_only, row.mobile_image_url, row.poster_href]), [
    ['poster', true, poster.mobile_image_url, poster.poster_href],
    ['standard', false, '', ''],
    ['bad-link', true, '', ''],
  ])
})

test('only missing hero poster columns allow a legacy read, retaining visibility, order and limit', async () => {
  const rows = { hero_slides: [{ id: 'old', title: '사진', is_visible: true, image_url: '/images/hero/photo.jpg' }] }
  for (const error of [
    { code: '42703', message: 'column hero_slides.poster_only does not exist' },
    { code: 'PGRST204', message: "Could not find the 'mobile_image_url' column" },
  ]) {
    const calls = stubPublicReads(rows, call => call.fields.includes('poster_only') ? error : null)
    const result = await publicData.getPublicHeroSlides({ limit: 5 })
    assert.equal(result.data[0].poster_only, false)
    assert.equal(result.data[0].image_url, rows.hero_slides[0].image_url)
    assert.equal(calls.length, 2)
    assert.deepEqual(calls[1].filters, [['is_visible', true]])
    assert.deepEqual(calls[1].order, [['display_order', true], ['created_at', true]])
    assert.equal(calls[1].limit, 5)
    assert.deepEqual(calls[0], { ...calls[1], fields: [...calls[1].fields, 'poster_only', 'mobile_image_url', 'poster_href'] })
  }
  for (const error of [
    { code: '42501', message: 'permission denied for column poster_href' },
    { code: '42703', message: 'column hero_slides.is_visible does not exist' },
  ]) {
    const calls = stubPublicReads(rows, () => error)
    assert.ok((await publicData.getPublicHeroSlides()).error)
    assert.equal(calls.length, 1)
  }
})

test('public settings, copy, directions and profiles exclude editor metadata, private notes and obsolete contacts', async () => {
  const visible = { id: 'example', is_visible: true, internal_notes: 'PRIVATE' }
  const calls = stubPublicReads({
    site_settings: [{ ...visible, site_title: '예시', email: 'choir@example.org', home_about_title: 'PRIVATE' }],
    site_texts: [{ key: 'sample', value: '공개', is_active: true, updated_by: 'PRIVATE', description: 'PRIVATE' }],
    locations: [{ ...visible, address: '예시 주소', phone: 'PRIVATE', email: 'PRIVATE', fax: 'PRIVATE' }],
    support_settings: [{ ...visible, contact_phone: '공식 전화', enable_online_submission: true }],
    conductor: [{ ...visible, profile_summary: '공개 프로필', message: 'PRIVATE', hero_quote: 'PRIVATE' }],
    accompanist: [{ ...visible, role: 'PRIVATE', message: '공개 인사말' }, { is_visible: false, name: 'PRIVATE' }],
    get_public_sponsors: [{ ...visible, name: '공개 명칭' }, { is_visible: false, name: 'PRIVATE' }],
  })
  const [about, contact] = await Promise.all([publicData.getPublicAboutData(), publicData.getPublicContactData()])
  assert.equal(about.error, null)
  assert.equal(contact.error, null)
  assert.equal(about.data.conductor.profile_summary, '공개 프로필')
  assert.equal(about.data.accompanists[0].message, '공개 인사말')
  assert.equal(contact.data.location.address, '예시 주소')
  assert.equal(contact.data.siteSettings.email, 'choir@example.org')
  assert.equal(contact.data.supportSettings.contact_phone, '공식 전화')
  assert.equal(contact.data.siteTexts[0].value, '공개')
  assert.equal(contact.data.sponsors[0].name, '공개 명칭')
  assert.doesNotMatch(JSON.stringify([about, contact]), /PRIVATE/)
  const excluded = {
    conductor: ['hero_quote', 'message'], accompanist: ['role'], locations: ['phone', 'fax', 'email'],
    site_texts: ['label', 'description', 'updated_by'], site_settings: ['home_about_title'],
  }
  for (const { table, fields, filters } of calls) {
    assert.deepEqual(filters, [[table === 'site_texts' ? 'is_active' : 'is_visible', true]])
    for (const key of ['*', 'internal_notes', ...(excluded[table] ?? [])]) assert.ok(!fields.includes(key), table + '.' + key)
  }
})

test('legacy public reads remove only missing optional fields and retain visibility filters', async () => {
  const missing = { locations: 'image_caption', site_texts: 'default_value', support_settings: 'enable_online_submission' }
  const calls = stubPublicReads({
    support_settings: [{ is_visible: true }], locations: [{ is_visible: true, image_url: '/images/map.jpg' }],
  }, ({ table, fields }) => {
    const key = missing[table]
    if (!key || !fields.includes(key)) return null
    return table === 'site_texts'
      ? { code: 'PGRST204', message: "Could not find the 'default_value' column of 'site_texts' in the schema cache" }
      : { code: '42703', message: 'column ' + table + '.' + key + ' does not exist' }
  })
  const result = await publicData.getPublicContactData()
  assert.equal(result.error, null)
  assert.equal(result.data.supportSettings.enable_online_submission, false)
  assert.equal(result.data.location.image_url, '/images/map.jpg')
  for (const [table, key] of Object.entries(missing)) {
    const [first, retry, ...extra] = calls.filter(call => call.table === table)
    assert.deepEqual(extra, [])
    assert.deepEqual(retry, { ...first, fields: first.fields.filter(field => field !== key) })
  }
})

test('a stalled public read releases its caller and a new read can complete', async () => {
  const pending = Promise.withResolvers()
  await assert.rejects(publicData.withPublicReadTimeout(() => pending.promise, 5), /timed out/)
  assert.equal(await publicData.withPublicReadTimeout(async () => 'fresh'), 'fresh')
  pending.resolve('old')
})

test('public gallery failures do not expose database error details to visitors', async () => {
  stubPublicReads({}, () => ({ message: 'INTERNAL diagnostic data', code: 'P0001' }))
  const result = await publicData.getPublicGalleryImages()
  assert.equal(result.error, '갤러리 사진을 불러오지 못했습니다.')
  assert.equal(result.data, null)
})

test('profile access errors do not weaken public field or row restrictions', async () => {
  for (const error of [
    { code: '42501', message: 'permission denied for column profile_summary' },
    { code: '42703', message: 'column conductor.is_visible does not exist' },
  ]) {
    const calls = stubPublicReads({}, call => call.table === 'conductor' ? error : null)
    const result = await publicData.getPublicAboutData()
    assert.ok(result.error)
    assert.equal(calls.filter(call => call.table === 'conductor').length, 1)
  }
})

test('only a missing roster RPC allows the non-identifying legacy roster query', async () => {
  const rows = { members: [{ id: 'one', part: 'alto', name: 'PRIVATE', name_en: 'PRIVATE', photo_url: 'PRIVATE' }] }
  const calls = stubPublicReads(rows, undefined, { code: 'PGRST202', message: 'get_public_members does not exist' })
  const result = await publicData.getPublicAboutData()
  const legacy = calls.find(call => call.table === 'members')
  assert.deepEqual(legacy.fields, ['id', 'part', 'group_type', 'display_order'])
  assert.deepEqual(legacy.filters, [['is_visible', true]])
  assert.equal(result.data.members[0].display_name, null)
  assert.equal(result.data.members[0].display_name_en, null)
  assert.doesNotMatch(JSON.stringify(result.data.members), /PRIVATE/)
  const denied = stubPublicReads(rows, undefined, { code: '42501', message: 'permission denied for get_public_members' })
  assert.ok((await publicData.getPublicAboutData()).error)
  assert.ok(!denied.some(call => call.table === 'members'))
})

test('notice covers and popup images use the same URL checks on the public routes', async () => {
  for (const [source, expected] of [
    ['/images/notices/spring.jpg', '/images/notices/spring.jpg'],
    [' https://example.org/popup.jpg ', 'https://example.org/popup.jpg'],
    ['data:text/plain,test', ''], ['//example.org/popup.jpg', ''], ['not-a-url', ''], [null, ''],
  ]) {
    const row = { ...noticeRow('notice', '2026-12-01'), image_url: source, cover_image_url: source }
    stubPublicReads({ popup_notices: [row], notices: [row] })
    assert.equal((await publicData.getPublicPopupNotices()).data[0].image_url, expected)
    assert.equal((await publicData.getPublicNoticeById('notice')).data.cover_image_url, expected)
  }
})

function createHomeFallback(overrides = {}) {
  return {
    aboutSections: [],
    concerts: [],
    gallery: [],
    heroSlides: [],
    joinInfo: null,
    notices: [],
    popupNotices: [],
    posters: [],
    siteSettings: publicData.publicFallbacks.siteSettings,
    siteTexts: {},
    sponsors: [],
    videos: [],
    ...overrides,
  }
}

function createHomeResults(overrides = {}) {
  return {
    aboutSections: success([]),
    concerts: success([]),
    gallery: success([]),
    join: success({ faqs: [], joinInfo: null }),
    notices: success([]),
    popupNotices: success([]),
    posters: success([]),
    siteSettings: success(publicData.publicFallbacks.siteSettings),
    siteTexts: success([]),
    slides: success([]),
    sponsors: success([]),
    videos: success([]),
    ...overrides,
  }
}

test('formats the public date boundary in the Seoul time zone', () => {
  assert.equal(
    publicData.getSeoulDateString(new Date('2026-07-14T14:59:59.999Z')),
    '2026-07-14',
  )
  assert.equal(
    publicData.getSeoulDateString(new Date('2026-07-14T15:00:00.000Z')),
    '2026-07-15',
  )
})

test('filters upcoming concerts before sorting and limiting them', () => {
  const concerts = [
    createConcert({ date: '2026-07-14', id: 'past' }),
    createConcert({ date: '2026-07-15', id: 'cancelled', status: 'cancelled' }),
    createConcert({ date: '2026-07-16', id: 'hidden', isVisible: false }),
    createConcert({ date: '2026-07-18', id: 'later' }),
    createConcert({ date: '2026-07-15', id: 'today' }),
    createConcert({ date: '2026-07-17', id: 'next' }),
  ]

  const selected = publicData.selectUpcomingConcerts(concerts, {
    fromDate: '2026-07-15',
    limit: 2,
  })

  assert.deepEqual(
    selected.map((concert) => concert.id),
    ['today', 'next'],
  )
})

test('keeps successful home queries when another query fails', () => {
  const concert = createConcert({ date: '2026-07-15', id: 'live-concert' })
  const galleryImage = { id: 'live-gallery' }
  const result = publicDataHooks.resolveHomeData(
    createHomeResults({
      concerts: success([concert]),
      gallery: success([galleryImage]),
      notices: failure('공지사항을 불러오지 못했습니다.'),
    }),
    createHomeFallback(),
  )

  assert.equal(result.error, '공지사항을 불러오지 못했습니다.')
  assert.deepEqual(result.data.concerts, [concert])
  assert.deepEqual(result.data.gallery, [galleryImage])
  assert.deepEqual(result.data.notices, [])
})

test('explicit album names survive a gallery move even when they match a legacy category', async () => {
  const rows = [
    { id: 'legacy', title: '겨울 공연', category: 'concert', is_visible: true },
    { id: 'moved', title: '다른 제목', category: '{"collection":"정기연주회","album":"concert"}', is_visible: true },
  ]
  globalThis[concertFixtureKey] = {
    from(table) {
      assert.equal(table, 'gallery')
      return {
        select() { return this },
        eq(key, value) { assert.deepEqual([key, value], ['is_visible', true]); return this },
        order() { return this },
        data: rows, error: null,
      }
    },
  }
  const { data } = await publicData.getPublicGalleryImages()
  assert.equal(data[0].album_name, undefined)
  assert.equal(data[0].album_source_title, '겨울 공연')
  assert.equal(data[1].parent_category, '정기연주회')
  assert.equal(data[1].album_name, 'concert')
  assert.equal(data[1].album_source_title, '다른 제목')
  assert.equal(data[1].title, '다른 제목')
})

test('keeps successful gallery collections when one collection fails', () => {
  const galleryImage = { id: 'live-gallery' }
  const poster = { id: 'live-poster' }
  const result = publicDataHooks.resolveGalleryData(
    {
      images: success([galleryImage]),
      posters: success([poster]),
      videos: failure('영상 목록을 불러오지 못했습니다.'),
    },
  )

  assert.equal(result.error, '영상 목록을 불러오지 못했습니다.')
  assert.deepEqual(result.data.images, [galleryImage])
  assert.deepEqual(result.data.posters, [poster])
  assert.deepEqual(result.data.videos, [])
})

test('does not replace failed live collections with example content', () => {
  const fallbackConcert = createConcert({ date: '2026-07-15', id: 'fallback' })
  const fallbackGallery = { id: 'fallback-gallery' }
  const fallbackNotice = { id: 'fallback-notice' }
  const result = publicDataHooks.resolveHomeData(
    createHomeResults({
      concerts: failure('공연 실패'),
      gallery: failure('갤러리 실패'),
      notices: failure('공지 실패'),
    }),
    createHomeFallback({
      concerts: [fallbackConcert],
      gallery: [fallbackGallery],
      notices: [fallbackNotice],
    }),
  )

  assert.deepEqual(result.data.concerts, [])
  assert.deepEqual(result.data.gallery, [])
  assert.deepEqual(result.data.notices, [])
})

test('keeps public collection fallbacks empty', () => {
  assert.deepEqual(publicData.publicFallbacks.concerts, [])
  assert.deepEqual(publicData.publicFallbacks.gallery, [])
  assert.deepEqual(publicData.publicFallbacks.heroSlides, [])
  assert.deepEqual(publicData.publicFallbacks.notices, [])
})

test('maps a public member to the explicit safe field set only', () => {
  const member = publicData.mapPublicMember({
    created_at: 'private-value',
    description: 'private-value',
    display_order: 3,
    group_type: 'current',
    id: 'member-1',
    member_status: 'active',
    name: 'private-value',
    part: 'soprano',
    photo_url: 'private-value',
    public_display_name: '김○',
    public_display_name_en: 'K○',
  })

  assert.deepEqual(member, {
    display_name: '김○',
    display_name_en: 'K○',
    display_order: 3,
    group_type: 'current',
    id: 'member-1',
    member_status: 'active',
    part: 'soprano',
  })
  assert.equal('name' in member, false)
  assert.equal('photo_url' in member, false)
  assert.equal('description' in member, false)
})

test('public staff roles allow only approved classifications for non-accompanist staff', () => {
  const row = { id: 'staff', public_display_name: '공개 이름', group_type: 'staff', part: 'tenor', member_status: 'active', display_order: 0 }
  for (const staff_role of ['playing_coach', 'trainer', 'administration_planning', 'planning_pr', 'treasurer']) {
    const member = publicData.mapPublicMember({ ...row, staff_role, description: 'PRIVATE ROLE NOTES', name: 'PRIVATE NAME' })
    assert.equal(member.staff_role, staff_role)
    assert.equal('description' in member, false)
    assert.equal('name' in member, false)
  }
  for (const override of [
    { staff_role: 'PRIVATE ROLE NOTES' },
    { staff_role: 'treasurer', part: 'accompanist' },
    { staff_role: 'playing_coach', group_type: 'university' },
    { staff_role: null },
  ]) assert.equal('staff_role' in publicData.mapPublicMember({ ...row, ...override }), false)
})

test('the public join guide receives the configured dates and falls back only for missing date columns', async () => {
  for (const code of [null, '42703', 'PGRST204', '42501']) {
    const calls = []
    const dates = { recruitment_starts_at: '2026-11-01T01:00:00Z', recruitment_ends_at: '2027-01-01T07:00:00Z' }
    globalThis[concertFixtureKey] = { from(table) {
      let period
      const query = {
        select(columns) {
          if (table === 'join_info') {
            calls.push(columns)
            period = Object.keys(dates).every(key => columns.split(',').includes(key))
            assert.ok(!columns.includes('application_url'))
          }
          return query
        },
        eq(key, value) { assert.deepEqual([key, value], ['is_visible', true]); return query },
        limit() { return query },
        order() { return { data: [], error: null } },
        maybeSingle() {
          if (period && code) return { data: null, error: { code, message: 'join_info.recruitment_starts_at' } }
          return { data: { id: 'guide', is_visible: true, ...(period ? dates : {}) }, error: null }
        },
      }
      return query
    } }
    const { data, error } = await publicData.getPublicJoinData()
    if (code === '42501') {
      assert.ok(error)
      assert.equal(calls.length, 1)
    } else {
      assert.equal(error, null)
      assert.equal(data.joinInfo.id, 'guide')
      assert.equal(calls.length, code ? 2 : 1)
      assert.equal(data.joinInfo.recruitment_ends_at, code ? undefined : dates.recruitment_ends_at)
    }
  }
})
