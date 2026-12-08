import assert from 'node:assert/strict'
import { after, test } from 'node:test'

import { createServer } from 'vite'

const concertFixtureKey = '__smyc_public_concert_fixture__'
const vite = await createServer({
  appType: 'custom',
  configFile: false,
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
