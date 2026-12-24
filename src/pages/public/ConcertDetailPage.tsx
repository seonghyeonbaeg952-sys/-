import { PublicCopyButton } from '../../components/common/PublicCopyButton'
import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import { workflowCopy, workflowDate, workflowTime, workflowTextLanguage, type WorkflowTranslate } from '../../components/common/workflowCopy'
import { FormattedCopy } from '../../components/site-editor/FormattedCopy'
import { useSiteEditor } from '../../components/site-editor/useSiteEditor'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'

import { Button } from '../../components/common/Button'
import { EmptyState } from '../../components/common/EmptyState'
import { ErrorState } from '../../components/common/ErrorState'
import { LoadingState } from '../../components/common/LoadingState'
import { SeoHead } from '../../components/common/SeoHead'
import { TransitionLink } from '../../components/common/TransitionLink'
import { ConcertPoster } from '../../components/concerts/ConcertPoster'
import { concertCalendarFile } from '../../components/concerts/concertCalendar'
import {
  concertDescriptionBlocks,
  formatConcertBookingStart,
  getConcertBooking,
  getConcertDateLabel,
  getConcertMetaLine,
  getConcertPeriod,
  getConcertTitleParts,
  getSafeHttpUrl,
  getSeoulDateString,
} from '../../components/concerts/concertScheduleModel'
import { useConcertBookingClock } from '../../components/concerts/useConcertBookingClock'
import { useConcertDetailData } from '../../hooks/usePublicData'
import { usePageCopy } from '../../components/site-editor/usePageCopy'
import type { Concert } from '../../types/content'
import '../../styles/concerts-page.css'
import '../../styles/concert-detail.css'

function buildConcertStructuredData(concert: Concert, translate: WorkflowTranslate, now: number) {
  const isUpcoming = getConcertPeriod(concert, getSeoulDateString(new Date(now))) === 'upcoming'
  const booking = getConcertBooking(concert, now)
  const actionUrl = isUpcoming
    ? (booking?.status === 'open' ? booking.url : getSafeHttpUrl(concert.apply_url))
    : null
  const posterUrl = getSafeHttpUrl(concert.poster_url)
  const location = concert.location.trim()
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: concert.title,
    startDate: concert.date,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    eventStatus: concert.status === 'cancelled'
      ? 'https://schema.org/EventCancelled'
      : 'https://schema.org/EventScheduled',
    description: concert.description.trim() || workflowCopy(translate, '{title} 공연 정보를 서울모테트청소년합창단 홈페이지에서 확인하세요.', { title: concert.title }),
    ...(posterUrl ? { image: [posterUrl] } : {}),
    ...(location ? { location: { '@type': 'Place', name: location } } : {}),
    performer: { '@type': 'MusicGroup', name: translate('서울모테트청소년합창단') },
    organizer: { '@type': 'Organization', name: translate('서울모테트청소년합창단'), url: window.location.origin },
    url: new URL(`/concerts/${encodeURIComponent(concert.id)}`, window.location.origin).toString(),
    ...(actionUrl ? { offers: { '@type': 'Offer', url: actionUrl } } : {}),
  }
}

function CalendarLink({ concert, now }: { concert: Concert; now: number }) {
  const t = usePageCopy('concert-detail')
  const [requested, setRequested] = useState(false)
  const [checkedAt, setCheckedAt] = useState(now)
  const calendar = useMemo(() => concertCalendarFile(concert, Math.max(now, checkedAt)), [concert, now, checkedAt])

  useEffect(() => {
    if (!calendar) return
    const delay = Math.min(2_147_483_647, Math.max(1, calendar.startsAt - Date.now()))
    const timer = window.setTimeout(() => setCheckedAt(Date.now()), delay)
    return () => window.clearTimeout(timer)
  }, [calendar])

  if (!calendar) return null
  return (
    <>
      <a
        className="concert-detail__utility"
        download={calendar.filename}
        href={calendar.href}
        onClick={() => setRequested(true)}
        title={t('calendarHint')}
      >
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M7 3v4m10-4v4M3 10h18m-9 3v5m-2.5-2.5h5" />
        </svg>
        <FormattedCopy page="concert-detail" id="concert-detail.addCalendar" text={t('addCalendar')}>{t('addCalendar')}</FormattedCopy>
      </a>
      <span className="concert-detail__calendar-hint" role="status">
        {requested && <FormattedCopy page="concert-detail" id="concert-detail.calendarHint" text={t('calendarHint')}>{t('calendarHint')}</FormattedCopy>}
      </span>
    </>
  )
}

function ConcertInformation({ concert, now, listUrl }: { concert: Concert; now: number; listUrl: string }) {
  const { state, search } = useLocation()
  const { enabled, language, translate } = useSampleLanguage()
  const english = enabled && language === 'en'
  const { copy: copyText } = useSiteEditor()
  const t = usePageCopy('concert-detail')
  const dateLabel = getConcertDateLabel(concert.date)
  const { title, subtitle } = getConcertTitleParts(concert.title)
  const today = getSeoulDateString(new Date(now))
  const period = getConcertPeriod(concert, today)
  const posterUrl = getSafeHttpUrl(concert.poster_url)
  const booking = getConcertBooking(concert, now)
  const ticketUrl = booking?.status === 'open' ? booking.url : null
  const applyUrl = period === 'upcoming' ? getSafeHttpUrl(concert.apply_url) : null
  const hasFutureDate = dateLabel === '날짜 미정' || concert.date.trim() >= today
  const isClosed = concert.status === 'closed' && hasFutureDate && !booking
  const isArchived = period === 'past' && !hasFutureDate
  const status = concert.status === 'cancelled' ? 'cancelled' : isClosed ? 'closed' : isArchived ? 'past' : 'upcoming'
  const statusKey = `concert-detail.status.${status}`
  const statusLabel = { cancelled: '공연 취소', closed: '접수·예매 마감', past: '지난 공연', upcoming: '공연 예정' }[status]
  const sections = [
    { id: 'concert-description', title: t('introduction'), present: Boolean(concert.description.trim()) },
    { id: 'concert-program', title: t('program'), present: concert.program.length > 0 },
    { id: 'concert-performers', title: t('performers'), present: concert.performers.length > 0 },
  ].filter(section => section.present)

  return (
    <article className={`concert-detail__article${posterUrl ? ' concert-detail__article--with-poster' : ''}`}>
      <div className="concert-detail__summary">
        <p className="concert-detail__status"><FormattedCopy page="concert-detail" id={statusKey} text={copyText('concert-detail', statusKey, statusLabel)}>{copyText('concert-detail', statusKey, statusLabel)}</FormattedCopy></p>
        <h1>
          <span lang={workflowTextLanguage(title, english)}>{title}</span>
          {subtitle && <>{' '}<span className="concerts-page__subtitle" lang={workflowTextLanguage(subtitle, english)}>{subtitle}</span></>}
        </h1>
        <time className="concert-detail__date" dateTime={dateLabel === '날짜 미정' ? undefined : concert.date}>
          {workflowDate(concert.date, translate(dateLabel), english, true)}
        </time>
        <p className="concert-detail__meta">{english ? <><span lang={workflowTextLanguage(concert.time, english)}>{workflowTime(concert.time.trim(), english) || translate('시간 미정')}</span> · <span lang={workflowTextLanguage(concert.location, english)}>{concert.location.trim() || translate('장소 추후 안내')}</span></> : getConcertMetaLine(concert)}</p>
      </div>

      <div className="concert-detail__controls">
        <div className="concert-detail__actions">
          {booking?.status === 'scheduled' ? (
            <p className="concert-detail__booking-time">
              {translate('예매 시작')} <time dateTime={new Date(booking.opensAt).toISOString()}>{formatConcertBookingStart(booking.opensAt, english)}</time>
            </p>
          ) : null}
          {ticketUrl ? <a className="concert-detail__button concert-detail__button--primary" href={ticketUrl} rel="noopener noreferrer" target="_blank">{<FormattedCopy page="concert-detail" id="concert-detail.ticket" text={t('ticket')}>{t('ticket')}</FormattedCopy>} <span aria-hidden="true">→</span></a> : null}
          {applyUrl ? <a className="concert-detail__button concert-detail__button--primary" href={applyUrl} rel="noopener noreferrer" target="_blank">{<FormattedCopy page="concert-detail" id="concert-detail.apply" text={t('apply')}>{t('apply')}</FormattedCopy>} <span aria-hidden="true">→</span></a> : null}
          <TransitionLink className={`concert-detail__button${ticketUrl || applyUrl ? '' : ' concert-detail__button--primary'}`} to={listUrl}>{<FormattedCopy page="concert-detail" id="concert-detail.list" text={t('list')}>{t('list')}</FormattedCopy>}</TransitionLink>
          <TransitionLink className="concert-detail__button" to="/contact#form">{<FormattedCopy page="concert-detail" id="concert-detail.inquiry" text={t('inquiry')}>{t('inquiry')}</FormattedCopy>}</TransitionLink>
        </div>
        <div className="concert-detail__utilities">
          <CalendarLink concert={concert} key={concert.id} now={now} />
          <PublicCopyButton target={{ type: 'concerts', id: concert.id }} />
        </div>
      </div>

      {posterUrl ? <ConcertPoster key={posterUrl} src={posterUrl} title={concert.title} /> : null}

      {sections.length > 0 ? (
        <div className="concert-detail__body">
          {sections.length > 1 && (
            <nav className="concert-detail__index" aria-label={concert.title}>
              {sections.map(section => (
                <Link key={section.id} to={{ search, hash: `#${section.id}` }} replace state={state}>
                  {section.title} <span aria-hidden="true">↓</span>
                </Link>
              ))}
            </nav>
          )}
          {concert.description.trim() ? (
            <section aria-labelledby="concert-description">
              <h2 id="concert-description"><FormattedCopy page="concert-detail" id="concert-detail.introduction" text={t('introduction')}>{t('introduction')}</FormattedCopy></h2>
              {concertDescriptionBlocks(concert.description).map(({ label, body }, index) => (
                <p key={index} lang={workflowTextLanguage(body, english)}>
                  {label && <strong className="concert-detail__lead">{label}</strong>}
                  {body}
                </p>
              ))}
            </section>
          ) : null}
          {concert.program.length > 0 ? <section aria-labelledby="concert-program"><h2 id="concert-program">{<FormattedCopy page="concert-detail" id="concert-detail.program" text={t('program')}>{t('program')}</FormattedCopy>}</h2><ul>{concert.program.map((item, index) => <li key={`${index}-${item}`} lang={workflowTextLanguage(item, english)}>{item}</li>)}</ul></section> : null}
          {concert.performers.length > 0 ? (
            <section aria-labelledby="concert-performers">
              <h2 id="concert-performers">
                <FormattedCopy page="concert-detail" id="concert-detail.performers" text={t('performers')}>{t('performers')}</FormattedCopy>
              </h2>
              <ul>
                {concert.performers.map((item, index) => {
                  const firstLineEnd = item.indexOf('\n')
                  return (
                    <li key={`${index}-${item}`} lang={workflowTextLanguage(item, english)}>
                      {firstLineEnd > 0 ? <><strong>{item.slice(0, firstLineEnd)}</strong>{item.slice(firstLineEnd)}</> : item}
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}

export function ConcertDetailPage() {
  const { translate } = useSampleLanguage()
  const { copy: copyText } = useSiteEditor()
  const t = usePageCopy('concert-detail')
  const { concertId } = useParams()
  const { state } = useLocation()
  const search = typeof state?.concertListSearch === 'string' ? state.concertListSearch : ''
  const anchor = state?.fromConcertRow && concertId ? `#concert-row-${encodeURIComponent(concertId)}` : ''
  const listUrl = `/concerts${search ? '?' + search : ''}${anchor}`
  const concertData = useConcertDetailData(concertId)
  const concert = !concertData.error && !concertData.isLoading ? concertData.data : null
  const now = useConcertBookingClock(concert ? [concert] : [])
  const structuredData = useMemo(
    () => concert && getConcertDateLabel(concert.date) !== '날짜 미정' ? buildConcertStructuredData(concert, translate, now) : undefined,
    [concert, now, translate],
  )

  return (
    <div className="concert-detail">
      <SeoHead
        description={concert?.description || translate('서울모테트청소년합창단 공연 상세 정보')}
        image={getSafeHttpUrl(concert?.poster_url) ?? undefined}
        jsonLd={structuredData}
        noIndex={!concertData.isLoading && !concert}
        path={concertId ? `/concerts/${encodeURIComponent(concertId)}` : '/concerts'}
        title={concert?.title || translate('공연 상세')}
      />
      <div className="concert-detail__container">
        <nav aria-label={copyText("concert-detail", "concert-detail.fixed.ConcertDetailPage.a631fbd972", "공연 탐색")} className="concert-detail__breadcrumb">
          <TransitionLink to={listUrl}><span aria-hidden="true">←</span> {<FormattedCopy page="concert-detail" id="concert-detail.back" text={t('back')}>{t('back')}</FormattedCopy>}</TransitionLink>
        </nav>
        {concertData.isLoading ? <LoadingState label={t('loading')} /> : null}
        {!concertData.isLoading && concertData.error ? (
          <ErrorState action={<Button onClick={concertData.refetch}>{<FormattedCopy page="concert-detail" id="concert-detail.retry" text={t('retry')}>{t('retry')}</FormattedCopy>}</Button>} description={translate(concertData.error)} />
        ) : null}
        {!concertData.isLoading && !concertData.error && !concert ? (
          <EmptyState action={<Button href="/concerts" variant="secondary">{<FormattedCopy page="concert-detail" id="concert-detail.list" text={t('list')}>{t('list')}</FormattedCopy>}</Button>} title={t('missing')} />
        ) : null}
        {concert ? <ConcertInformation concert={concert} now={now} listUrl={listUrl} /> : null}
      </div>
    </div>
  )
}
