import { normalizePublicSearch } from '../../utils/publicSearch'
import type { Concert, ConcertStatus } from '../../types/content'

export type ConcertScheduleItem = Pick<
  Concert,
  | 'category'
  | 'date'
  | 'id'
  | 'is_visible'
  | 'location'
  | 'status'
  | 'time'
  | 'title'
> &
  Partial<Omit<Concert, 'category' | 'date' | 'id' | 'is_visible' | 'location' | 'status' | 'time' | 'title'>>

export type ConcertPeriod = 'past' | 'upcoming'

export type ConcertSchedule<T extends ConcertScheduleItem> = {
  featured: T | null
  past: T[]
  upcoming: T[]
}

export type ConcertFilters = {
  category: string
  query: string
  year: string
}

export type ConcertBookingOptions = Pick<Concert, 'status' | 'ticket_url' | 'ticket_opens_at'>

type ConcertBooking = { status: 'open'; url: string } | { status: 'scheduled'; opensAt: number }

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const ISO_BOOKING_START_PATTERN = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/

const bookingDateFormatters = {
  en: new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' }),
  ko: new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' }),
}

/** The CMS stores plain text. Emphasise short lead-ins, preserving the original line breaks. */
export function concertDescriptionBlocks(text: string) {
  return text.trim().split(/\r?\n(?:[ \t]*\r?\n)+/).map((paragraph) => {
    const line = /^([^\r\n]+)\r?\n/.exec(paragraph)
    const label = line?.[1].trim()
    if (line && label && label.length <= 32 && /^[\p{L}][\p{L}\p{M} ·&/–-]*$/u.test(label)) {
      return { label, body: paragraph.slice(line[0].length) }
    }
    return { label: null, body: paragraph }
  })
}

export function getConcertTitleParts(value: string) {
  const separator = ' · '
  const index = value.indexOf(separator)
  const subtitle = index > 0 ? value.slice(index + separator.length).trim() : ''

  return subtitle
    ? { title: value.slice(0, index).trimEnd(), subtitle }
    : { title: value, subtitle: null }
}

export function getConcertDateLabel(value: string | null | undefined) {
  const dateString = value?.trim() ?? ''
  if (!ISO_DATE_PATTERN.test(dateString)) return '날짜 미정'

  const date = new Date(`${dateString}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateString) {
    return '날짜 미정'
  }
  const weekday = new Intl.DateTimeFormat('ko-KR', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(date)
  return `${dateString.replaceAll('-', '. ')}. (${weekday})`
}

function normalizeDate(value: string | null | undefined) {
  const normalized = value?.trim() ?? ''

  return ISO_DATE_PATTERN.test(normalized) ? normalized : null
}

function compareDates(
  left: { date: string | null; index: number },
  right: { date: string | null; index: number },
  direction: 'ascending' | 'descending',
) {
  if (left.date && right.date) {
    const dateDifference = left.date.localeCompare(right.date)

    if (dateDifference !== 0) {
      return direction === 'ascending' ? dateDifference : -dateDifference
    }
  } else if (left.date) {
    return -1
  } else if (right.date) {
    return 1
  }

  return left.index - right.index
}

export function getSeoulDateString(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'Asia/Seoul',
    year: 'numeric',
  }).format(date)
}

export function getConcertPeriod(
  concert: Pick<ConcertScheduleItem, 'date' | 'status'>,
  today: string,
): ConcertPeriod {
  if (concert.status === 'cancelled' || concert.status === 'closed') {
    return 'past'
  }

  const concertDate = normalizeDate(concert.date)

  return concertDate && concertDate < today ? 'past' : 'upcoming'
}

export function buildConcertSchedule<T extends ConcertScheduleItem>(
  sourceRows: readonly T[],
  today: string,
): ConcertSchedule<T> {
  const visibleRows = sourceRows
    .map((concert, index) => ({
      concert,
      date: normalizeDate(concert.date),
      index,
    }))
    .filter(({ concert }) => concert.is_visible !== false)

  const upcoming = visibleRows
    .filter(({ concert }) => getConcertPeriod(concert, today) === 'upcoming')
    .sort((left, right) => compareDates(left, right, 'ascending'))
    .map(({ concert }) => concert)

  const past = visibleRows
    .filter(({ concert }) => getConcertPeriod(concert, today) === 'past')
    .sort((left, right) => compareDates(left, right, 'descending'))
    .map(({ concert }) => concert)

  return {
    featured: upcoming[0] ?? past[0] ?? null,
    past,
    upcoming,
  }
}

export function filterConcerts<T extends ConcertScheduleItem>(
  sourceRows: readonly T[],
  filters: ConcertFilters,
) {
  const normalizedQuery = normalizePublicSearch(filters.query)

  return sourceRows.filter((concert) => {
    if (concert.is_visible === false) {
      return false
    }

    const matchesCategory =
      filters.category === 'all' || concert.category === filters.category
    const matchesYear =
      filters.year === 'all' || normalizeDate(concert.date)?.slice(0, 4) === filters.year
    return (
      matchesCategory &&
      matchesYear &&
      (!normalizedQuery || normalizePublicSearch(`${concert.title} ${concert.location}`).includes(normalizedQuery))
    )
  })
}

/** Only the initial landing view previews a past concert alongside upcoming dates. */
export function concertResults<T extends ConcertScheduleItem>(
  schedule: ConcertSchedule<T>,
  options: { period: string | null; hasFilters: boolean; archiveYear: string },
) {
  const { upcoming, past } = schedule
  const archiveYear = (item: T) => normalizeDate(item.date)?.slice(0, 4) ?? ''
  const archiveYears = Array.from(new Set(past.map(archiveYear).filter(Boolean)))
  const preview = !options.period && !options.hasFilters && !options.archiveYear
  const period = preview || options.period === 'upcoming' ? 'upcoming' : options.period === 'past' ? 'past' : 'all'
  const activeArchiveYear = period !== 'upcoming' && archiveYears.includes(options.archiveYear)
    ? options.archiveYear : ''
  const displayedArchiveRows = preview ? past.slice(0, 1)
    : period === 'upcoming' ? []
      : activeArchiveYear ? past.filter(item => archiveYear(item) === activeArchiveYear) : past
  const resultCount = (period === 'past' ? 0 : upcoming.length) + displayedArchiveRows.length
  return {
    period, preview, archiveYears, activeArchiveYear, displayedArchiveRows, resultCount,
    totalCount: upcoming.length + past.length,
  }
}

export function getConcertMetaLine(
  concert: Pick<ConcertScheduleItem, 'location' | 'time'>,
) {
  const time = concert.time.trim() || '시간 미정'
  const location = concert.location.trim() || '장소 추후 안내'

  return `${time} · ${location}`
}

export function getConcertStatusLabel(
  status: ConcertStatus,
  period: ConcertPeriod,
) {
  if (status === 'cancelled') {
    return '취소'
  }

  if (period === 'past') {
    return '지난 공연'
  }

  return status === 'open' ? '예매 가능' : '예정'
}

export function getSafeHttpUrl(value: string | null | undefined) {
  const normalized = value?.trim()

  if (!normalized) {
    return null
  }

  try {
    const url = new URL(normalized)

    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.toString()
      : null
  } catch {
    return null
  }
}

export function getConcertBooking(concert: ConcertBookingOptions, now: number): ConcertBooking | null {
  const url = getSafeHttpUrl(concert.ticket_url)
  if (!url || concert.status === 'cancelled') return null

  const start = concert.ticket_opens_at?.trim()
  if (!start) return { status: 'open', url }

  const datePart = ISO_BOOKING_START_PATTERN.exec(start)?.[1]
  if (!datePart) return null
  const calendarDate = new Date(`${datePart}T00:00:00Z`)
  const opensAt = Date.parse(start)
  if (!Number.isFinite(opensAt) || !Number.isFinite(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== datePart) return null

  return now >= opensAt ? { status: 'open', url } : { status: 'scheduled', opensAt }
}

export function formatConcertBookingStart(opensAt: number, english: boolean) {
  return `${bookingDateFormatters[english ? 'en' : 'ko'].format(opensAt)} KST`
}
