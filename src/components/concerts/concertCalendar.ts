import { fromSeoulDateTimeLocal } from '../../lib/joinRecruitment'
import type { Concert } from '../../types/content'
import { getConcertPeriod, getSeoulDateString } from './concertScheduleModel'

type CalendarConcert = Pick<Concert, 'id' | 'title' | 'date' | 'time' | 'status' | 'location' | 'is_visible'>
const encoder = new TextEncoder()
const choirHost = 'seoulmotetyouthchoir.com'

// The CMS time is a free-text field. Only accept one unambiguous start time.
function startTime(date: string, time: string) {
  const clock = /^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(time)
  const korean = /^(오전|오후)\s*(0?[1-9]|1[0-2])시(?:\s*([0-5]?\d)분)?$/.exec(time)
  const english = /^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i.exec(time)
  if (!clock && !korean && !english) return null

  const afternoon = korean?.[1] === '오후' || english?.[3].toUpperCase() === 'PM'
  const hour = clock ? Number(clock[1]) : Number(korean?.[2] ?? english?.[1]) % 12 + (afternoon ? 12 : 0)
  const minute = clock?.[2] ?? korean?.[3] ?? english?.[2] ?? '00'
  const iso = fromSeoulDateTimeLocal(`${date}T${String(hour).padStart(2, '0')}:${minute.padStart(2, '0')}`)
  return iso ? Date.parse(iso) + Number(clock?.[3] ?? 0) * 1000 : null
}

function text(value: string) {
  return value.trim().replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n').replace(/[\p{Cc}\p{Cs}]/gu, ' ')
}

// RFC 5545 §3.1 counts UTF-8 octets including the continuation space.
function fold(line: string) {
  let result = ''
  let bytes = 0
  for (const character of line) {
    const size = encoder.encode(character).length
    if (bytes + size > 75) {
      result += '\r\n '
      bytes = 1
    }
    result += character
    bytes += size
  }
  return result
}

function timestamp(value: number) {
  return new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

export function concertCalendarFile(concert: CalendarConcert, now: number) {
  if (!concert.is_visible || !concert.title.trim() || !/^[\w-]+$/.test(concert.id)) return null
  if (getConcertPeriod(concert, getSeoulDateString(new Date(now))) !== 'upcoming') return null

  const date = concert.date.trim()
  const startsAt = startTime(date, concert.time.trim())
  if (startsAt === null || startsAt <= now) return null

  const calendar = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Seoul Motet Youth Choir//Concerts//EN',
    'BEGIN:VEVENT',
    'UID:' + concert.id + '@' + choirHost,
    'DTSTAMP:' + timestamp(now),
    'DTSTART:' + timestamp(startsAt),
    'SUMMARY:' + text(concert.title),
    ...(concert.location.trim() ? ['LOCATION:' + text(concert.location)] : []),
    'URL:https://' + choirHost + '/concerts/' + concert.id,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].map(fold).join('\r\n')

  return {
    startsAt,
    filename: 'SMYC-' + date + '.ics',
    href: 'data:text/calendar;charset=utf-8,' + encodeURIComponent(calendar),
  }
}
