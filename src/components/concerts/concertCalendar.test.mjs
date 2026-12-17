import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const vite = await createServer({ appType: 'custom', configFile: false, logLevel: 'silent', server: { middlewareMode: true } })
after(() => vite.close())
const { concertCalendarFile } = await vite.ssrLoadModule('/src/components/concerts/concertCalendar.ts')
const now = Date.parse('2027-12-30T12:15:50Z')
const concert = {
  id: 'concert-1', title: '정기연주회', location: '서울', date: '2028-01-01',
  time: '19:30', status: 'scheduled', is_visible: true,
}
const content = file => decodeURIComponent(file.href.slice(file.href.indexOf(',') + 1))

test('calendar encodes Korean, English and 24-hour Seoul starts as UTC, including a year boundary', () => {
  for (const [time, stamp] of [
    ['오후 7시 30분', '20280101T103000Z'], ['7:30 PM', '20280101T103000Z'],
    ['19:30:05', '20280101T103005Z'], ['오전 12시', '20271231T150000Z'],
    ['12:00 PM', '20280101T030000Z'], ['00:01', '20271231T150100Z'],
  ]) {
    const file = concertCalendarFile({ ...concert, time }, now)
    assert.equal(file.filename, 'SMYC-2028-01-01.ics')
    assert.ok(content(file).includes('DTSTART:' + stamp + '\r\n'), time)
  }
})

test('missing, ambiguous, invalid, elapsed, closed and non-public events have no calendar link', () => {
  for (const fields of [
    { is_visible: false }, { status: 'cancelled' }, { status: 'closed' }, { date: '2027-12-29' },
    { date: '2028-02-30' }, { date: '' }, { title: '' }, { id: 'bad\r\nUID:2' },
    ...['', '시간 미정', '7시', '24:00', '19:60', '13:00 PM', '오전 0시', '19:00 / 20:00'].map(time => ({ time })),
  ]) assert.equal(concertCalendarFile({ ...concert, ...fields }, now), null, JSON.stringify(fields))
  const start = Date.parse('2028-01-01T10:30:00Z')
  assert.equal(concertCalendarFile(concert, start), null)
  assert.ok(concertCalendarFile({ ...concert, status: 'open' }, start - 1))
})

test('calendar folds whole Unicode characters and escapes text without adding event properties or sensitive fields', () => {
  const title = '한글🎼'.repeat(30)
  const file = concertCalendarFile({
    ...concert, title, location: '서울, 홀; B\\1\r\nEND:VEVENT\nATTENDEE:guest',
    ticket_url: 'https://example.org/private', description: 'private',
  }, now)
  assert.match(file.href, /^data:text\/calendar;charset=utf-8,/)
  const data = content(file)
  assert.ok(data.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n'))
  assert.ok(data.split('\r\n').every(line => Buffer.byteLength(line) <= 75))
  const unfolded = data.replaceAll('\r\n ', '')
  assert.ok(unfolded.includes('SUMMARY:' + title + '\r\n'))
  assert.ok(unfolded.includes('LOCATION:서울\\, 홀\\; B\\\\1\\nEND:VEVENT\\nATTENDEE:guest\r\n'))
  assert.ok(unfolded.includes('UID:concert-1@seoulmotetyouthchoir.com\r\n'))
  assert.ok(unfolded.includes('DTSTAMP:20271230T121550Z\r\n'))
  assert.doesNotMatch(unfolded, /private|\r\n(?:DTEND|DURATION|ATTENDEE):/)
})
