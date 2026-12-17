import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import { SiteImage } from '../../features/site-photos/SiteImage'
import { workflowCopy, workflowDate, workflowTime, workflowTextLanguage } from '../../components/common/workflowCopy'
import { EditableLayout } from '../../components/site-editor/EditableLayout'
import { FormattedCopy } from '../../components/site-editor/FormattedCopy'
import { useSiteEditor } from '../../components/site-editor/useSiteEditor'
import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

import { ConcertFilterDrawer } from '../../components/concerts/ConcertFilterDrawer'
import {
  buildConcertSchedule,
  filterConcerts,
  formatConcertBookingStart,
  getConcertBooking,
  getConcertDateLabel,
  getConcertPeriod,
  getConcertStatusLabel,
  getConcertTitleParts,
  getSafeHttpUrl,
  getSeoulDateString,
} from '../../components/concerts/concertScheduleModel'
import { useConcertBookingClock } from '../../components/concerts/useConcertBookingClock'
import { EmptyState } from '../../components/common/EmptyState'
import { ErrorState } from '../../components/common/ErrorState'
import { FilterSelect } from '../../components/common/FilterSelect'
import { LoadingState } from '../../components/common/LoadingState'
import { SeoHead } from '../../components/common/SeoHead'
import { TransitionLink } from '../../components/common/TransitionLink'
import { useConcertsData } from '../../hooks/usePublicData'
import { usePageCopy } from '../../components/site-editor/usePageCopy'
import { CopyLines } from '../../components/site-editor/SiteCopy'
import '../../styles/concerts-page.css'
import type { Concert } from '../../types/content'

type PeriodFilter = 'all' | 'past' | 'upcoming'

const FEATURED_ARCHIVE_IMAGE = '/images/about/conductor/smyc-performance-2026.jpg'

const categoryLabels: Record<string, string> = {
  church: '교회·예배연주',
  invited: '초청연주',
  other: '기타',
  past: '지난 공연',
  regular: '정기연주회',
  special: '특별연주',
}

const concertsPageDescription =
  '서울모테트청소년합창단의 정기연주회, 초청연주, 특별연주 일정과 공연 정보를 확인합니다.'

function getCategoryLabel(category: string) {
  return categoryLabels[category] ?? (category.trim() || '기타')
}

function getDateParts(dateString: string, locale = 'ko-KR') {
  const match = dateString.match(/^(\d{4})-(\d{2})-(\d{2})$/)

  if (!match) {
    return {
      monthDay: '—.—',
      weekday: '',
      year: '',
    }
  }

  const [, year, month, day] = match
  const utcDate = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  const weekday = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    weekday: 'short',
  }).format(utcDate)

  return {
    monthDay: `${month}.${day}`,
    weekday,
    year,
  }
}

function getPeriodFilter(value: string | null): PeriodFilter {
  if (value === 'all' || value === 'past' || value === 'upcoming') {
    return value
  }

  return value ? 'all' : 'upcoming'
}

function PosterPlate({ concert }: { concert: Concert }) {
  const { translate } = useSampleLanguage()
  const { copy: copyText } = useSiteEditor()
  const [failedPosterUrl, setFailedPosterUrl] = useState<string | null>(null)
  const safePosterUrl = getSafeHttpUrl(concert.poster_url)
  const canShowPoster = Boolean(safePosterUrl && safePosterUrl !== failedPosterUrl)

  return (
    <div
      aria-label={
        canShowPoster
          ? workflowCopy(translate, '{title} 포스터', { title: concert.title })
          : workflowCopy(translate, '{title} 포스터 준비 중', { title: concert.title })
      }
      className="concerts-page__poster-plate"
      role="img"
    >
      {canShowPoster ? (
        <img
          alt=""
          onError={() => setFailedPosterUrl(safePosterUrl)}
          src={safePosterUrl ?? undefined}
        />
      ) : (
        <div className="concerts-page__poster-fallback">
          <span>{<FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.f34c03131f" text={copyText("concerts", "concerts.fixed.ConcertsPage.f34c03131f", "SEOUL MOTET YOUTH CHOIR")}>{copyText("concerts", "concerts.fixed.ConcertsPage.f34c03131f", "SEOUL MOTET YOUTH CHOIR")}</FormattedCopy>}</span>
          <i aria-hidden="true" />
          <strong>{<FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.d9399485e9" text={copyText("concerts", "concerts.fixed.ConcertsPage.d9399485e9", "SMYC")}>{copyText("concerts", "concerts.fixed.ConcertsPage.d9399485e9", "SMYC")}</FormattedCopy>}</strong>
          <small>{<FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.01d1d0ac27" text={copyText("concerts", "concerts.fixed.ConcertsPage.01d1d0ac27", "CONCERT PROGRAM")}>{copyText("concerts", "concerts.fixed.ConcertsPage.01d1d0ac27", "CONCERT PROGRAM")}</FormattedCopy>}</small>
        </div>
      )}
    </div>
  )
}

function ConcertTitle({ value, english }: { value: string; english: boolean }) {
  const { title, subtitle } = getConcertTitleParts(value)
  return (
    <>
      <span lang={workflowTextLanguage(title, english)}>{title}</span>
      {subtitle && <>{' '}<span className="concerts-page__subtitle" lang={workflowTextLanguage(subtitle, english)}>{subtitle}</span></>}
    </>
  )
}

function BookingAction({ concert, booking }: { concert: Concert; booking: ReturnType<typeof getConcertBooking> }) {
  const { enabled, language, translate } = useSampleLanguage()
  if (!booking) return null
  if (booking.status === 'scheduled') {
    return (
      <p className="concerts-page__booking-time">
        {translate('예매 시작')} <time dateTime={new Date(booking.opensAt).toISOString()}>{formatConcertBookingStart(booking.opensAt, enabled && language === 'en')}</time>
      </p>
    )
  }

  return (
    <a aria-label={`${concert.title} · ${translate('예매하기')}`} className="concerts-page__event-booking" href={booking.url} rel="noopener noreferrer" target="_blank">
      {translate('예매하기')} <span aria-hidden="true">↗</span>
    </a>
  )
}

function FeaturedStage({ concert, today, now }: { concert: Concert | null; today: string; now: number }) {
  const [params] = useSearchParams()
  const { enabled, language, translate } = useSampleLanguage()
  const english = enabled && language === 'en'
  const { copy: copyText } = useSiteEditor()
  const t = usePageCopy('concerts')
  if (!concert) {
    return (
      <div className="concerts-page__stage concerts-page__stage--empty">
        <SiteImage alt="" aria-hidden="true" src={FEATURED_ARCHIVE_IMAGE} />
        <div className="concerts-page__stage-wash" />
        <div className="concerts-page__stage-empty-copy">
          <span>{<FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.01d1d0ac27" text={copyText("concerts", "concerts.fixed.ConcertsPage.01d1d0ac27", "CONCERT PROGRAM")}>{copyText("concerts", "concerts.fixed.ConcertsPage.01d1d0ac27", "CONCERT PROGRAM")}</FormattedCopy>}</span>
          <strong>{<FormattedCopy page="concerts" id="concerts.emptyStage" text={t('emptyStage')}>{t('emptyStage')}</FormattedCopy>}</strong>
        </div>
      </div>
    )
  }

  const dateParts = getDateParts(concert.date, english ? 'en-GB' : 'ko-KR')
  const period = getConcertPeriod(concert, today)
  const booking = period === 'upcoming' ? getConcertBooking(concert, now) : null
  return (
    <div className="concerts-page__stage">
      <div className="concerts-page__stage-copy">
        <p>{period === 'upcoming' ? <FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.3548dbe981" text={copyText("concerts", "concerts.fixed.ConcertsPage.3548dbe981", "NEXT PERFORMANCE")}>{copyText("concerts", "concerts.fixed.ConcertsPage.3548dbe981", "NEXT PERFORMANCE")}</FormattedCopy> : <FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.92a738581a" text={copyText("concerts", "concerts.fixed.ConcertsPage.92a738581a", "LATEST RECORD")}>{copyText("concerts", "concerts.fixed.ConcertsPage.92a738581a", "LATEST RECORD")}</FormattedCopy>}</p>
        <strong className="concerts-page__stage-date">{dateParts.monthDay}</strong>
        <h2><ConcertTitle value={concert.title} english={english} /></h2>
        <span>
          {[dateParts.weekday, workflowTime(concert.time.trim(), english) || translate('시간 미정')]
            .filter(Boolean)
            .join(' · ')}
          <br />
          {concert.location.trim() || <FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.660394603a" text={copyText("concerts", "concerts.fixed.ConcertsPage.660394603a", "장소 추후 안내")}>{copyText("concerts", "concerts.fixed.ConcertsPage.660394603a", "장소 추후 안내")}</FormattedCopy>}
        </span>
      </div>
      <div className="concerts-page__stage-poster">
        <PosterPlate concert={concert} />
      </div>
      <div className="concerts-page__stage-actions">
        <TransitionLink
          aria-label={workflowCopy(translate, '{title} 공연 상세 보기', { title: concert.title })}
          className="concerts-page__stage-link"
          state={{ concertListSearch: params.toString() }}
          to={`/concerts/${concert.id}`}
        >
          <FormattedCopy page="concerts" id="concerts.detail" text={t('detail')}>{t('detail')}</FormattedCopy> <span aria-hidden="true">→</span>
        </TransitionLink>
        <BookingAction concert={concert} booking={booking} />
      </div>
    </div>
  )
}

function ConcertRow({ concert, today, now, showPoster }: { concert: Concert; today: string; now: number; showPoster: boolean }) {
  const { enabled, language, translate } = useSampleLanguage()
  const english = enabled && language === 'en'
  const { copy: copyText } = useSiteEditor()
  const [params] = useSearchParams()
  const fullDate = getConcertDateLabel(concert.date)
  const period = getConcertPeriod(concert, today)
  const hasPoster = showPoster && Boolean(getSafeHttpUrl(concert.poster_url))
  const booking = getConcertBooking(concert, now)
  const showOpenStatus = booking?.status === 'open' || (concert.status === 'open' && booking?.status !== 'scheduled')
  const rowStatus = concert.status === 'cancelled' ? 'cancelled' : showOpenStatus ? 'open' : 'scheduled'
  const statusKey = `concerts.status.${rowStatus === 'cancelled' ? 'cancelled' : period === 'past' ? 'past' : rowStatus === 'open' ? 'open' : 'upcoming'}`

  return (
    <article className="concerts-page__event" data-has-poster={hasPoster} data-ticket-open={booking?.status === 'open' || undefined}>
      <TransitionLink
        aria-label={workflowCopy(translate, period === 'past' ? '{title} 공연 기록 보기' : '{title} 공연 상세 보기', { title: concert.title })}
        id={`concert-row-${concert.id}`}
        className="concerts-page__event-link"
        state={{ concertListSearch: params.toString(), fromConcertRow: true }}
        to={`/concerts/${concert.id}`}
      >
        <time
          className="concerts-page__event-date"
          dateTime={fullDate === '날짜 미정' ? undefined : concert.date.trim()}
        >
          <strong>{workflowDate(concert.date, translate(fullDate), english, true)}</strong>
          <span>{concert.time.trim() ? workflowTime(concert.time.trim(), english) : <FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.8b6b258c88" text={copyText("concerts", "concerts.fixed.ConcertsPage.8b6b258c88", "시간 미정")}>{copyText("concerts", "concerts.fixed.ConcertsPage.8b6b258c88", "시간 미정")}</FormattedCopy>}</span>
        </time>

        {hasPoster ? (
          <span className="concerts-page__event-poster">
            <PosterPlate concert={concert} />
          </span>
        ) : null}

        <div className="concerts-page__event-copy">
          <p>
            <FormattedCopy page="concerts" id={`concerts.category.${concert.category}`} text={copyText('concerts', `concerts.category.${concert.category}`, getCategoryLabel(concert.category))}>{copyText('concerts', `concerts.category.${concert.category}`, getCategoryLabel(concert.category))}</FormattedCopy> ·{' '}
            <FormattedCopy page="concerts" id={statusKey} text={copyText('concerts', statusKey, getConcertStatusLabel(rowStatus, period))}>{copyText('concerts', statusKey, getConcertStatusLabel(rowStatus, period))}</FormattedCopy>
          </p>
          <h3><ConcertTitle value={concert.title} english={english} /></h3>
          <span>{concert.location.trim() || <FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.660394603a" text={copyText("concerts", "concerts.fixed.ConcertsPage.660394603a", "장소 추후 안내")}>{copyText("concerts", "concerts.fixed.ConcertsPage.660394603a", "장소 추후 안내")}</FormattedCopy>}</span>
        </div>

        <span className="concerts-page__event-action">
          <span className="concerts-page__event-action-label">
            {period === 'past' ? <FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.d2276a8437" text={copyText("concerts", "concerts.fixed.ConcertsPage.d2276a8437", "기록 보기")}>{copyText("concerts", "concerts.fixed.ConcertsPage.d2276a8437", "기록 보기")}</FormattedCopy> : <FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.c326892968" text={copyText("concerts", "concerts.fixed.ConcertsPage.c326892968", "공연 상세")}>{copyText("concerts", "concerts.fixed.ConcertsPage.c326892968", "공연 상세")}</FormattedCopy>}
          </span>
          <span aria-hidden="true">→</span>
        </span>
      </TransitionLink>
      <BookingAction concert={concert} booking={booking} />
    </article>
  )
}

export function ConcertsPage() {
  const { enabled, language, translate } = useSampleLanguage()
  const english = enabled && language === 'en'
  const { copy: copyText } = useSiteEditor()
  const t = usePageCopy('concerts')
  const concertsData = useConcertsData()
  const [searchParams, setSearchParams] = useSearchParams()
  const categoryFilter = searchParams.get('category') || 'all'
  const yearFilter = searchParams.get('year') || 'all'
  // Input events must update the visible value synchronously even while the router
  // is committing the previous location (notably for Hangul composition).
  const searchInput = useRef<HTMLInputElement>(null)
  const [searchValue, setSearchValue] = useState(() => searchParams.get('q') ?? '')
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const selectedArchiveYear = searchParams.get('archive') ?? ''
  const now = useConcertBookingClock(concertsData.data)
  const today = useMemo(() => getSeoulDateString(new Date(now)), [now])
  const hasFilters = Boolean(searchValue.trim()) || categoryFilter !== 'all' || yearFilter !== 'all'
  const periodFilter = getPeriodFilter(searchParams.get('filter') ?? (hasFilters ? 'all' : null))

  const categories = useMemo(
    () =>
      Array.from(
        new Set(concertsData.data.map((concert) => concert.category).filter(Boolean)),
      ).sort((left, right) => left.localeCompare(right, 'ko-KR')),
    [concertsData.data],
  )

  const years = useMemo(
    () =>
      Array.from(
        new Set(
          concertsData.data
            .map((concert) => getDateParts(concert.date).year)
            .filter(Boolean),
        ),
      ).sort((left, right) => right.localeCompare(left)),
    [concertsData.data],
  )

  const rawSchedule = useMemo(
    () => buildConcertSchedule(concertsData.data, today),
    [concertsData.data, today],
  )

  const filteredConcerts = useMemo(
    () =>
      filterConcerts(concertsData.data, {
        category: categoryFilter,
        query: searchValue,
        year: yearFilter,
      }),
    [categoryFilter, concertsData.data, searchValue, yearFilter],
  )

  const filteredSchedule = useMemo(
    () => buildConcertSchedule(filteredConcerts, today),
    [filteredConcerts, today],
  )

  const archiveYears = useMemo(
    () =>
      Array.from(
        new Set(
          filteredSchedule.past
            .map((concert) => getDateParts(concert.date).year)
            .filter(Boolean),
        ),
      ),
    [filteredSchedule.past],
  )

  const activeArchiveYear = archiveYears.includes(selectedArchiveYear)
    ? selectedArchiveYear
    : (archiveYears[0] ?? '')
  const archiveRowsForYear = filteredSchedule.past.filter(
    (concert) => !activeArchiveYear || getDateParts(concert.date).year === activeArchiveYear,
  )
  const displayedArchiveRows =
    periodFilter === 'upcoming' ? archiveRowsForYear.slice(0, 1) : archiveRowsForYear
  const activeFilterCount = Number(categoryFilter !== 'all') + Number(yearFilter !== 'all')
  const resultCount = filteredSchedule.upcoming.length + filteredSchedule.past.length
  const emptySearch = hasFilters && (
    periodFilter === 'past' ? !filteredSchedule.past.length
      : periodFilter === 'upcoming' ? !filteredSchedule.upcoming.length
        : !resultCount
  )
  const showUpcoming = !emptySearch && periodFilter !== 'past' &&
    (periodFilter === 'upcoming' || filteredSchedule.upcoming.length > 0 || !resultCount)
  const showArchive = !emptySearch && (periodFilter === 'past' || displayedArchiveRows.length > 0)

  const categoryOptions = useMemo(
    () => [
      { label: copyText('concerts', 'concerts.options.allTypes', '전체 유형'), value: 'all' },
      ...categories.map((category) => ({
        label: copyText('concerts', `concerts.category.${category}`, getCategoryLabel(category)),
        value: category,
      })),
    ],
    [categories, copyText],
  )
  const yearOptions = useMemo(
    () => [
      { label: copyText('concerts', 'concerts.options.allDates', '날짜 전체'), value: 'all' },
      ...years.map((year) => ({ label: workflowCopy(translate, '{year}년', { year }), value: year })),
    ],
    [years, copyText, translate],
  )

  const concertListStructuredData = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      itemListElement: [...rawSchedule.upcoming, ...rawSchedule.past]
        .slice(0, 20)
        .map((concert, index) => ({
          '@type': 'ListItem',
          name: concert.title,
          position: index + 1,
          url: new URL(`/concerts/${concert.id}`, window.location.origin).toString(),
        })),
    }),
    [rawSchedule.past, rawSchedule.upcoming],
  )

  function updateFilter(key: 'filter' | 'category' | 'year' | 'archive' | 'q', value: string) {
    const next = new URLSearchParams(searchParams)
    if (!value || (value === 'all' && (key === 'year' || key === 'category'))) next.delete(key)
    else next.set(key, value)
    if (key !== 'archive') next.delete('archive')
    setSearchParams(next, { replace: true, preventScrollReset: true })
  }

  const setYearFilter = (value: string) => updateFilter('year', value)
  const setCategoryFilter = (value: string) => updateFilter('category', value)
  function resetFilters() {
    setSearchValue('')
    const next = new URLSearchParams(searchParams)
    for (const key of ['q', 'category', 'year', 'archive', 'filter']) next.delete(key)
    setSearchParams(next, { replace: true, preventScrollReset: true })
  }

  return (
    <>
      <SeoHead
        description={translate(concertsPageDescription)}
        jsonLd={concertListStructuredData}
        path="/concerts"
        title={copyText("concerts", "concerts.fixed.ConcertsPage.e926e08ea7", "공연·소식")}
      />

      <div className="concerts-page">
        <section className="concerts-page__hero" aria-labelledby="concerts-page-title">
          <div className="concerts-page__hero-inner">
            <div className="concerts-page__hero-copy">
              <p>{<FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.b799293c64" text={copyText("concerts", "concerts.fixed.ConcertsPage.b799293c64", "CONCERT PROGRAM ·")}>{copyText("concerts", "concerts.fixed.ConcertsPage.b799293c64", "CONCERT PROGRAM ·")}</FormattedCopy>}{' '}
                {getDateParts(rawSchedule.featured?.date ?? '').year || today.slice(0, 4)}{' '}{<FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.563c7ab915" text={copyText("concerts", "concerts.fixed.ConcertsPage.563c7ab915", "SEASON")}>{copyText("concerts", "concerts.fixed.ConcertsPage.563c7ab915", "SEASON")}</FormattedCopy>}</p>
              <i aria-hidden="true" />
              <EditableLayout id="concerts.intro.title"><h1 id="concerts-page-title">
                <FormattedCopy page="concerts" id="concerts.title" text={t('title')} lineBreaks><CopyLines text={t('title')} /></FormattedCopy>
              </h1></EditableLayout>
              <EditableLayout id="concerts.intro.description"><span>{<FormattedCopy page="concerts" id="concerts.description" text={t('description')}>{t('description')}</FormattedCopy>}</span></EditableLayout>
              <nav aria-label={copyText("concerts", "concerts.fixed.ConcertsPage.917033508b", "공연·소식 바로가기")} className="concerts-page__local-nav">
                <a aria-current="page" href="#concert-discovery">
                  {<FormattedCopy page="concerts" id="concerts.schedule" text={t('schedule')}>{t('schedule')}</FormattedCopy>}
                </a>
                <TransitionLink to="/notices">{<FormattedCopy page="concerts" id="concerts.notices" text={t('notices')}>{t('notices')}</FormattedCopy>}</TransitionLink>
              </nav>
            </div>
            <FeaturedStage concert={rawSchedule.featured} today={today} now={now} />
          </div>
        </section>

        <section className="concerts-page__discovery" id="concert-discovery">
          <div className="concerts-page__discovery-inner">
            <div className="concerts-page__discovery-heading">
              <h2>{<FormattedCopy page="concerts" id="concerts.find" text={t('find')}>{t('find')}</FormattedCopy>}</h2>
              <p aria-live="polite">{english ? workflowCopy(translate, '전체 {count}개 · 날짜순', { count: resultCount }) : <>{<FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.5e1c40e141" text={copyText("concerts", "concerts.fixed.ConcertsPage.5e1c40e141", "전체 ")}>{copyText("concerts", "concerts.fixed.ConcertsPage.5e1c40e141", "전체 ")}</FormattedCopy>}{resultCount}{<FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.578c084317" text={copyText("concerts", "concerts.fixed.ConcertsPage.578c084317", "개 · 날짜순")}>{copyText("concerts", "concerts.fixed.ConcertsPage.578c084317", "개 · 날짜순")}</FormattedCopy>}</>}</p>
            </div>

            <div className="concerts-page__filter-bar">
              <div aria-label={copyText("concerts", "concerts.fixed.ConcertsPage.8d666faa0e", "공연 기간")} className="concerts-page__period-tabs" role="group">
                {(
                  [
                    ['all', workflowCopy(translate, '전체 {count}', { count: resultCount })],
                    ['upcoming', workflowCopy(translate, '예정 공연 {count}', { count: filteredSchedule.upcoming.length })],
                    ['past', workflowCopy(translate, '지난 공연 {count}', { count: filteredSchedule.past.length })],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    aria-label={label}
                    aria-pressed={periodFilter === value}
                    className={periodFilter === value ? 'is-active' : ''}
                    key={value}
                    onClick={() => updateFilter('filter', value)}
                    type="button"
                  >
                    <span className="concerts-page__period-long">{label}</span>
                    <span className="concerts-page__period-short">
                      {value === 'all'
                        ? <FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.a4b69faf0c" text={copyText("concerts", "concerts.fixed.ConcertsPage.a4b69faf0c", "전체")}>{copyText("concerts", "concerts.fixed.ConcertsPage.a4b69faf0c", "전체")}</FormattedCopy>
                        : value === 'upcoming'
                          ? workflowCopy(translate, '예정 {count}', { count: filteredSchedule.upcoming.length })
                          : workflowCopy(translate, '지난 {count}', { count: filteredSchedule.past.length })}
                    </span>
                  </button>
                ))}
              </div>

              <div className="concerts-page__controls">
                <label className="concerts-page__search">
                  <span className="sr-only">{copyText("concerts", "concerts.fixed.ConcertsPage.bcadcd5a45", "공연명 또는 장소 검색")}</span>
                  <input
                    ref={searchInput}
                    enterKeyHint="search"
                    onKeyDown={event => {
                      if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                      const first = event.currentTarget.closest('.concerts-page')?.querySelector<HTMLElement>(
                        '.concerts-page__event-link, .concerts-page__no-match button',
                      )
                      if (first) {
                        event.preventDefault()
                        first.focus({ preventScroll: true })
                        first.scrollIntoView({ block: 'center' })
                      }
                    }}
                    onChange={event => {
                      setSearchValue(event.target.value)
                      updateFilter('q', event.target.value)
                    }}
                    placeholder={t('search')}
                    type="search"
                    value={searchValue}
                  />
                </label>

                <div className="concerts-page__desktop-filters">
                  <FilterSelect
                    label={t('dateFilter')}
                    onChange={setYearFilter}
                    options={yearOptions}
                    value={yearFilter}
                  />
                  <FilterSelect
                    label={t('categoryFilter')}
                    onChange={setCategoryFilter}
                    options={categoryOptions}
                    value={categoryFilter}
                  />
                  <button className="concerts-page__reset" onClick={resetFilters} type="button">
                    {<FormattedCopy page="concerts" id="concerts.reset" text={t('reset')}>{t('reset')}</FormattedCopy>}
                  </button>
                </div>

                <button
                  aria-expanded={isFilterOpen}
                  aria-haspopup="dialog"
                  className="concerts-page__filter-trigger"
                  onClick={() => setIsFilterOpen(true)}
                  type="button"
                >
                  <span>{<FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.dc613f56f8" text={copyText("concerts", "concerts.fixed.ConcertsPage.dc613f56f8", "필터 ")}>{copyText("concerts", "concerts.fixed.ConcertsPage.dc613f56f8", "필터 ")}</FormattedCopy>}{activeFilterCount}</span>
                  <span aria-hidden="true">＋</span>
                </button>
              </div>
            </div>

            <p className={activeFilterCount ? 'concerts-page__filter-summary' : 'sr-only'}>
              {periodFilter === 'all'
                ? <FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.0395af6295" text={copyText("concerts", "concerts.fixed.ConcertsPage.0395af6295", "전체 공연")}>{copyText("concerts", "concerts.fixed.ConcertsPage.0395af6295", "전체 공연")}</FormattedCopy>
                : periodFilter === 'past'
                  ? <FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.1b32435851" text={copyText("concerts", "concerts.fixed.ConcertsPage.1b32435851", "지난 공연")}>{copyText("concerts", "concerts.fixed.ConcertsPage.1b32435851", "지난 공연")}</FormattedCopy>
                  : <FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.b89c609993" text={copyText("concerts", "concerts.fixed.ConcertsPage.b89c609993", "예정 공연")}>{copyText("concerts", "concerts.fixed.ConcertsPage.b89c609993", "예정 공연")}</FormattedCopy>}{' '}
              · {categoryFilter === 'all' ? <FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.52f8bd3b3e" text={copyText("concerts", "concerts.fixed.ConcertsPage.52f8bd3b3e", "전체 유형")}>{copyText("concerts", "concerts.fixed.ConcertsPage.52f8bd3b3e", "전체 유형")}</FormattedCopy> : <FormattedCopy page="concerts" id={`concerts.category.${categoryFilter}`} text={copyText('concerts', `concerts.category.${categoryFilter}`, getCategoryLabel(categoryFilter))}>{copyText('concerts', `concerts.category.${categoryFilter}`, getCategoryLabel(categoryFilter))}</FormattedCopy>} ·{' '}
              {yearFilter === 'all' ? <FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.2458d99325" text={copyText("concerts", "concerts.fixed.ConcertsPage.2458d99325", "날짜 제한 없음")}>{copyText("concerts", "concerts.fixed.ConcertsPage.2458d99325", "날짜 제한 없음")}</FormattedCopy> : workflowCopy(translate, '{year}년', { year: yearFilter })}
            </p>
          </div>
        </section>

        {concertsData.isLoading ? (
          <section className="concerts-page__state" aria-label={copyText("concerts", "concerts.fixed.ConcertsPage.b2ebc6c88b", "공연 목록 로딩")}>
            <LoadingState label={t('loading')} />
          </section>
        ) : null}

        {!concertsData.isLoading && concertsData.error ? (
          <section className="concerts-page__state">
            <ErrorState
              action={
                <button
                  className="concerts-page__state-action"
                  onClick={() => void concertsData.refetch()}
                  type="button"
                >
                  {<FormattedCopy page="concerts" id="concerts.retry" text={t('retry')}>{t('retry')}</FormattedCopy>}
                </button>
              }
              description={t('errorHelp')}
              title={t('error')}
            />
          </section>
        ) : null}

        {!concertsData.isLoading && !concertsData.error ? (
          <>
            {emptySearch && (
              <div className="concerts-page__state concerts-page__no-match">
                <p role="status">{t('noResults')}</p>
                <button
                  type="button"
                  className="concerts-page__state-action"
                  onClick={() => {
                    resetFilters()
                    searchInput.current?.focus()
                  }}
                >
                  {t('reset')}
                </button>
              </div>
            )}
            {showUpcoming ? (
              <section
                aria-labelledby="upcoming-concerts-title"
                className="concerts-page__upcoming"
                id="upcoming-concerts"
              >
                <div className="concerts-page__section-inner">
                  <div className="concerts-page__section-heading">
                    <h2 id="upcoming-concerts-title">{<FormattedCopy page="concerts" id="concerts.upcoming" text={t('upcoming')}>{t('upcoming')}</FormattedCopy>}</h2>
                    <p>{english ? workflowCopy(translate, '가까운 날짜순 · {count}개', { count: filteredSchedule.upcoming.length }) : <>{<FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.89545f172d" text={copyText("concerts", "concerts.fixed.ConcertsPage.89545f172d", "가까운 날짜순 · ")}>{copyText("concerts", "concerts.fixed.ConcertsPage.89545f172d", "가까운 날짜순 · ")}</FormattedCopy>}{filteredSchedule.upcoming.length}{<FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.a57ab05712" text={copyText("concerts", "concerts.fixed.ConcertsPage.a57ab05712", "개")}>{copyText("concerts", "concerts.fixed.ConcertsPage.a57ab05712", "개")}</FormattedCopy>}</>}</p>
                  </div>
                  <div aria-hidden="true" className="concerts-page__section-rule" />

                  {filteredSchedule.upcoming.length > 0 ? (
                    <div className="concerts-page__event-list">
                      {filteredSchedule.upcoming.map((concert) => (
                        <ConcertRow concert={concert} key={concert.id} now={now} today={today} showPoster={filteredSchedule.upcoming.length > 1 || concert.id !== rawSchedule.featured?.id} />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      compact
                      description={t('noUpcomingHelp')}
                      title={t('noUpcoming')}
                    />
                  )}
                </div>
              </section>
            ) : null}

            {showArchive ? (
              <section
                aria-labelledby="past-concerts-title"
                className="concerts-page__archive"
                id="past-concerts"
              >
                <div className="concerts-page__section-inner">
                  <div className="concerts-page__section-heading">
                    <h2 id="past-concerts-title">{<FormattedCopy page="concerts" id="concerts.archive" text={t('archive')}>{t('archive')}</FormattedCopy>}</h2>
                    <p>
                      {activeArchiveYear ? workflowCopy(translate, '{year}년', { year: activeArchiveYear }) : <FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.6e8b375a38" text={copyText("concerts", "concerts.fixed.ConcertsPage.6e8b375a38", "기록")}>{copyText("concerts", "concerts.fixed.ConcertsPage.6e8b375a38", "기록")}</FormattedCopy>} ·{' '}
                      {english ? workflowCopy(translate, '{count}개', { count: displayedArchiveRows.length }) : <>{displayedArchiveRows.length}{<FormattedCopy page="concerts" id="concerts.fixed.ConcertsPage.a57ab05712" text={copyText("concerts", "concerts.fixed.ConcertsPage.a57ab05712", "개")}>{copyText("concerts", "concerts.fixed.ConcertsPage.a57ab05712", "개")}</FormattedCopy>}</>}</p>
                  </div>

                  {archiveYears.length > 0 ? (
                    <div aria-label={copyText("concerts", "concerts.fixed.ConcertsPage.3c979bd0c0", "지난 공연 연도")} className="concerts-page__archive-years">
                      {archiveYears.map((year) => (
                        <button
                          aria-pressed={activeArchiveYear === year}
                          className={activeArchiveYear === year ? 'is-active' : ''}
                          key={year}
                          onClick={() => updateFilter('archive', year)}
                          type="button"
                        >
                          {year}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {displayedArchiveRows.length > 0 ? (
                    <div className="concerts-page__event-list concerts-page__event-list--archive">
                      {displayedArchiveRows.map((concert) => (
                        <ConcertRow concert={concert} key={concert.id} now={now} today={today} showPoster={displayedArchiveRows.length > 1 || concert.id !== rawSchedule.featured?.id} />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      compact
                      description={t('noArchiveHelp')}
                      title={t('noArchive')}
                    />
                  )}
                </div>
              </section>
            ) : null}
          </>
        ) : null}
      </div>

      <ConcertFilterDrawer
        category={categoryFilter}
        categoryOptions={categoryOptions}
        isOpen={isFilterOpen}
        onCategoryChange={setCategoryFilter}
        onClose={() => setIsFilterOpen(false)}
        onReset={resetFilters}
        onYearChange={setYearFilter}
        resultCount={resultCount}
        year={yearFilter}
        yearOptions={yearOptions}
      />
    </>
  )
}
