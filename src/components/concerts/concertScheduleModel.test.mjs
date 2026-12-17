import assert from 'node:assert/strict'
import { after, test } from 'node:test'

import { createServer } from 'vite'

const vite = await createServer({
  appType: 'custom',
  configFile: false,
  logLevel: 'silent',
  root: process.cwd(),
  server: { middlewareMode: true },
})

let concertScheduleModel = null
let loadError = null

try {
  concertScheduleModel = await vite.ssrLoadModule(
    '/src/components/concerts/concertScheduleModel.ts',
  )
} catch (error) {
  loadError = error
}

after(async () => {
  await vite.close()
})

test('only the landing view previews a past concert and each explicit period counts its own rows', () => {
  const model = concertScheduleModel
  const schedule = model.buildConcertSchedule([
    { id: 'upcoming', date: '2030-02-01' }, { id: 'latest', date: '2025-02-01' },
    { id: 'first', date: '2024-02-01' }, { id: 'second', date: '2024-01-01' },
    { id: 'hidden', date: '2024-03-01', is_visible: false },
  ], '2026-12-01')
  const results = (period, archiveYear = '', hasFilters = false) =>
    model.concertResults(schedule, { period, hasFilters, archiveYear })
  assert.deepEqual(results(null).displayedArchiveRows.map(row => row.id), ['latest'])
  assert.equal(results(null).resultCount, 2)
  assert.equal(results('upcoming').resultCount, 1)
  assert.deepEqual(results('upcoming', '2025').displayedArchiveRows, [])
  assert.equal(results('all').resultCount, 4)
  assert.equal(results(null, '', true).resultCount, 4)
  assert.equal(results('past').resultCount, 3)
  assert.equal(results('past', '2024').totalCount, 4)
  assert.deepEqual(results('past', '2024').displayedArchiveRows.map(row => row.id), ['first', 'second'])
  assert.equal(results('past', '1999').resultCount, 3)
})

test('a matching search in the other period does not inflate the selected count', () => {
  const model = concertScheduleModel
  const rows = [{ id: 'concert', title: '정기 연주회', date: '2030-01-01', location: '서울', category: 'regular' }]
  const filters = { query: '정기연주회', year: '2030', category: 'regular' }
  const schedule = model.buildConcertSchedule(model.filterConcerts(rows, filters), '2026-12-01')
  const result = model.concertResults(schedule, { period: 'past', hasFilters: true, archiveYear: '' })
  assert.equal(result.resultCount, 0)
  assert.equal(result.totalCount, 1)
  assert.deepEqual(model.filterConcerts(rows, { ...filters, year: '20' }), [])
})

test('concert copy keeps body breaks and distinguishes label lines from ordinary prose', () => {
  assert.deepEqual(concertScheduleModel.concertDescriptionBlocks(
    '안내입니다.\r\n문장이 이어집니다.\r\n \r\n예매·할인\r\n첫 줄\r\n다음 줄\n\nTickets & Access\nDetails\n\n2026. 12. 21.\n19:30\n\n단독 문단',
  ), [
    { label: null, body: '안내입니다.\r\n문장이 이어집니다.' },
    { label: '예매·할인', body: '첫 줄\r\n다음 줄' },
    { label: 'Tickets & Access', body: 'Details' },
    { label: null, body: '2026. 12. 21.\n19:30' },
    { label: null, body: '단독 문단' },
  ])
})

test('concert dates retain a full readable date and weekday, independent of local timezone', () => {
  assert.equal(concertScheduleModel.getConcertDateLabel('2026-09-19'), '2026. 09. 19. (토)')
  assert.equal(concertScheduleModel.getConcertDateLabel('2024-02-29'), '2024. 02. 29. (목)')
})

test('missing or impossible concert dates never roll over to a different calendar day', () => {
  for (const input of ['', null, undefined, '2026-02-29', '2026-04-31', '2026-13-01', '2026-00-01', '2026-09-00', 'not a date']) {
    assert.equal(concertScheduleModel.getConcertDateLabel(input), '날짜 미정', String(input))
  }
})

test('concert schedule model module is available', () => {
  assert.ok(concertScheduleModel, loadError?.message)
})

test('the featured concert heading separates the title and subtitle in either language', () => {
  for (const title of ['제12회 정기연주회', '12th Annual Concert']) {
    assert.deepEqual(concertScheduleModel.getConcertTitleParts(`${title} · A HOLY, SILENT NIGHT`), {
      title,
      subtitle: 'A HOLY, SILENT NIGHT',
    })
  }
  assert.deepEqual(concertScheduleModel.getConcertTitleParts('성탄 음악회'), {
    title: '성탄 음악회', subtitle: null,
  })
  assert.deepEqual(concertScheduleModel.getConcertTitleParts('성탄 음악회 · '), {
    title: '성탄 음악회 · ', subtitle: null,
  })
})

test(
  'CMS rows are classified by Seoul date and sorted without mutating source order',
  { skip: !concertScheduleModel },
  () => {
    const source = [
      {
        category: 'other',
        date: '2026-11-30',
        id: 'later',
        is_visible: true,
        location: '',
        status: 'scheduled',
        time: '',
        title: '시안3',
      },
      {
        category: 'other',
        date: '2026-08-31',
        id: 'stale-upcoming',
        is_visible: true,
        location: '',
        status: 'scheduled',
        time: '',
        title: '시안4',
      },
      {
        category: 'regular',
        date: '2026-09-19',
        id: 'next',
        is_visible: true,
        location: '세라믹 팔레스홀',
        status: 'open',
        time: '오후 7시',
        title: '제12회 정기연주회',
      },
      {
        category: 'special',
        date: '2026-12-01',
        id: 'cancelled',
        is_visible: true,
        location: '',
        status: 'cancelled',
        time: '',
        title: '취소 공연',
      },
      {
        category: 'other',
        date: '2026-10-30',
        id: 'hidden',
        is_visible: false,
        location: '',
        status: 'scheduled',
        time: '',
        title: '숨김 공연',
      },
    ]
    const originalIds = source.map((concert) => concert.id)

    const schedule = concertScheduleModel.buildConcertSchedule(
      source,
      '2026-09-01',
    )

    assert.deepEqual(
      schedule.upcoming.map((concert) => concert.id),
      ['next', 'later'],
    )
    assert.deepEqual(
      schedule.past.map((concert) => concert.id),
      ['cancelled', 'stale-upcoming'],
    )
    assert.equal(schedule.featured?.id, 'next')
    assert.deepEqual(source.map((concert) => concert.id), originalIds)
  },
)

test(
  'search, category and year filters are composable and ignore surrounding whitespace',
  { skip: !concertScheduleModel },
  () => {
    const concerts = [
      {
        category: 'regular',
        date: '2026-09-19',
        id: 'match',
        is_visible: true,
        location: '세라믹 팔레스홀',
        status: 'scheduled',
        time: '',
        title: '제12회 정기연주회',
      },
      {
        category: 'invited',
        date: '2025-05-03',
        id: 'other',
        is_visible: true,
        location: '예술의전당',
        status: 'closed',
        time: '',
        title: '초청연주',
      },
    ]

    const filtered = concertScheduleModel.filterConcerts(concerts, {
      category: 'regular',
      query: '  세라믹  ',
      year: '2026',
    })

    assert.deepEqual(filtered.map((concert) => concert.id), ['match'])
    assert.equal(
      concertScheduleModel.filterConcerts(concerts, {
        category: 'all',
        query: '',
        year: 'all',
      }).length,
      2,
    )
  },
)

test(
  'nullable metadata has readable fallbacks and unsafe CMS action URLs are rejected',
  { skip: !concertScheduleModel },
  () => {
    assert.equal(
      concertScheduleModel.getConcertMetaLine({ location: '', time: '' }),
      '시간 미정 · 장소 추후 안내',
    )
    assert.equal(
      concertScheduleModel.getConcertMetaLine({
        location: '세라믹 팔레스홀',
        time: '오후 7시',
      }),
      '오후 7시 · 세라믹 팔레스홀',
    )
    assert.equal(
      concertScheduleModel.getSafeHttpUrl('javascript:alert(1)'),
      null,
    )
    assert.equal(concertScheduleModel.getSafeHttpUrl('data:text/html,x'), null)
    assert.equal(
      concertScheduleModel.getSafeHttpUrl('https://tickets.example.com/show'),
      'https://tickets.example.com/show',
    )
  },
)

test('concert records provide a safe booking action only once the scheduled start is reached', () => {
  const now = Date.parse('2026-12-10T11:00:00Z')
  const url = 'https://tickets.example.com/show'
  const concert = { status: 'closed', ticket_url: `  ${url}  `, ticket_opens_at: '2026-12-10T20:00:00+09:00' }

  assert.deepEqual(concertScheduleModel.getConcertBooking(concert, now - 1), { status: 'scheduled', opensAt: now })
  assert.deepEqual(concertScheduleModel.getConcertBooking(concert, now), { status: 'open', url })
  assert.deepEqual(concertScheduleModel.getConcertBooking({ ...concert, ticket_opens_at: null }, now), { status: 'open', url })
  assert.deepEqual(concertScheduleModel.getConcertBooking({ ...concert, ticket_opens_at: undefined }, now), { status: 'open', url })
  assert.equal(concertScheduleModel.getConcertBooking({ ...concert, status: 'cancelled' }, now), null)
  assert.equal(concertScheduleModel.getConcertBooking({ ...concert, ticket_url: '' }, now), null)
  assert.equal(concertScheduleModel.getConcertBooking({ ...concert, ticket_url: 'javascript:alert(1)' }, now), null)
})

test('booking starts reject missing offsets and invalid calendar times', () => {
  const now = Date.parse('2026-03-01T00:00:00Z')
  const concert = { status: 'open', ticket_url: 'https://tickets.example.com/show' }

  for (const ticket_opens_at of ['bad', '2026-02-30T10:00:00Z', '2026-03-01T10:00:00', '2026-03-01T24:00:00Z']) {
    assert.equal(concertScheduleModel.getConcertBooking({ ...concert, ticket_opens_at }, now), null, ticket_opens_at)
  }
})

test('booking starts are formatted in Seoul time in Korean and English', () => {
  const start = Date.parse('2026-12-10T11:00:00Z')

  assert.match(concertScheduleModel.formatConcertBookingStart(start, false), /오후 8:00 KST$/)
  assert.match(concertScheduleModel.formatConcertBookingStart(start, true), /20:00 KST$/)
})

test('concert searches tolerate extra spaces, missing spaces and full-width digits', () => {
  const concert = { title: '제12회 정기연주회', location: '세라믹팔레스홀', is_visible: true }
  const rows = [concert, { ...concert, is_visible: false }]
  for (const query of ['제１２회정기연주회', '세라믹 팔레스홀']) {
    assert.deepEqual(concertScheduleModel.filterConcerts(rows, { query, category: 'all', year: 'all' }), [concert])
  }
})
