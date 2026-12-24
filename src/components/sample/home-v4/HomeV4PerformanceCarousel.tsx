import { useId, useRef, useState } from 'react'

import type { Concert } from '../../../types/content'
import { SiteImage } from '../../../features/site-photos/SiteImage'
import { useSampleLanguage } from '../../../features/sample-language/useSampleLanguage'
import { workflowDate, workflowTime } from '../../common/workflowCopy'
import { ConcertBookingLink } from '../../home/ConcertBookingLink'
import { HomeCopy } from '../../home/HomeCopy'
import { formatKoreanDate } from '../../../utils/formatDate'
import { Button } from '../../common/Button'
import { EmptyState } from '../../common/EmptyState'
import { getConcertTitleParts, getSafeHttpUrl } from '../../concerts/concertScheduleModel'
import { buildBrochurePreview } from './brochureContent'
import './HomeV4PerformanceCarousel.css'

type HomeV4PerformanceCarouselProps = {
  concertButtonLabel: string
  concerts: Concert[]
  description: string
  detailButtonLabel: string
  emptyButtonLabel: string
  emptyDescription: string
  emptyTitle: string
  title: string
}

function ConcertFolio({ concert }: { concert: Concert }) {
  const { enabled, language, translate, href: publicHref } = useSampleLanguage()
  const english = enabled && language === 'en'
  const [open, setOpen] = useState(false)
  const [failedUrl, setFailedUrl] = useState('')
  const toggle = useRef<HTMLButtonElement>(null)
  const id = useId()
  const poster = getSafeHttpUrl(concert.poster_url)
  const { program, note } = buildBrochurePreview(concert.description, concert.program, english)
  const action = open
    ? (english ? 'Close brochure' : '브로슈어 접기')
    : (english ? 'Open brochure' : '브로슈어 펼치기')

  const dateText = workflowDate(concert.date, formatKoreanDate(concert.date), english, true)
  const parts = getConcertTitleParts(concert.title)
  const image = poster && poster !== failedUrl ? (
    <img src={poster} loading="lazy" alt={english ? `Poster for ${concert.title}` : `${concert.title} 공연 포스터`}
      onError={() => setFailedUrl(poster)} />
  ) : (
    <SiteImage alt={english ? 'Seoul Motet Youth Choir in concert' : '서울모테트청소년합창단 연주 모습'}
      src="/images/home-v6/hero-performance.jpg" />
  )

  return (
    <div
      className="concert-folio"
      data-open={open}
      onKeyDown={event => {
        if (open && event.key === 'Escape') {
          setOpen(false)
          toggle.current?.focus({ preventScroll: true })
        }
      }}
    >
      <div className="concert-folio__stage">
        <button
          type="button"
          className="concert-folio__cover"
          aria-label={english ? `Open brochure for ${concert.title}` : `${concert.title} 브로슈어 펼치기`}
          aria-controls={id}
          aria-expanded={open}
          inert={open}
          onClick={() => {
            setOpen(true)
            toggle.current?.focus({ preventScroll: true })
          }}
        >
          {image}
        </button>
        <div className="concert-folio__spread" id={id} inert={!open} aria-hidden={!open}>
          <div className="concert-folio__panel concert-folio__art">
            <SiteImage alt="" src="/images/home-v6/hero-performance.jpg" />
            <div className="concert-folio__imprint">
              <p>{parts.title}</p>
              {parts.subtitle && <em>{parts.subtitle}</em>}
              <small lang="en">Seoul Motet Youth Choir</small>
            </div>
          </div>
          <div className="concert-folio__panel concert-folio__info">
            <h4>{english ? 'Performance' : '공연 안내'}</h4>
            <time dateTime={concert.date}>
              <span className="sr-only">{dateText}</span>
              <span aria-hidden="true" className="concert-folio__date">
                <span>{concert.date.slice(0, 4)}</span>
                {concert.date.slice(5, 10).replace('-', '.')}
              </span>
            </time>
            {concert.time && <p>{workflowTime(concert.time, english)}</p>}
            <p>{translate(concert.location || '공연장 추후 안내')}</p>
            <Button variant="ghost" href={publicHref('/contact?section=performance')} showArrow>
              {translate('공연 문의')}
            </Button>
            <span className="concert-folio__folio" aria-hidden="true">02</span>
          </div>
          <div className="concert-folio__panel concert-folio__leaf">
            <h4>{english ? 'Programme' : '연주 곡목'}</h4>
            {program.length ? (
              <ol>
                {program.map((item, index) => (
                  <li key={index}>
                    <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                    <span>{translate(item)}</span>
                  </li>
                ))}
              </ol>
            ) : <p>{translate(note)}</p>}
            <span className="concert-folio__folio" aria-hidden="true">03</span>
          </div>
        </div>
      </div>
      <button
        type="button"
        ref={toggle}
        className="concert-folio__switch"
        aria-controls={id}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {action}
        <span aria-hidden="true">{open ? '×' : '→'}</span>
      </button>
    </div>
  )
}

export function HomeV4PerformanceCarousel({
  concerts, title, description, detailButtonLabel, concertButtonLabel,
  emptyTitle, emptyDescription, emptyButtonLabel,
}: HomeV4PerformanceCarouselProps) {
  const { enabled, language, translate, href: publicHref } = useSampleLanguage()
  const english = enabled && language === 'en'
  const [selected, setSelected] = useState<string>()
  const visible = concerts.filter(concert => concert.is_visible).slice(0, 3)
  const index = Math.max(0, visible.findIndex(concert => concert.id === selected))
  const current = visible[index]
  const parts = current && getConcertTitleParts(current.title)
  const move = (step: number) => setSelected(visible[(index + step + visible.length) % visible.length].id)

  return (
    <div className="concert-edition">
      <div className="concert-edition__copy">
        <h2><HomeCopy sourceKey="home.concertProgram.title" text={title} /></h2>
        {description && <p><HomeCopy sourceKey="home.concertProgram.description" text={description} /></p>}
        {current && (
          <>
            <div className="concert-edition__details" aria-live="polite" aria-atomic="true">
              <p>NEXT CONCERT</p>
              <h3>
                {parts.title}
                {parts.subtitle && <span>{parts.subtitle}</span>}
              </h3>
              <p className="concert-edition__when">
                <time dateTime={current.date}>
                  {workflowDate(current.date, formatKoreanDate(current.date), english, true)}
                </time>
                {current.time && <span>{workflowTime(current.time, english)}</span>}
              </p>
              <p>{translate(current.location || '공연장 추후 안내')}</p>
            </div>
            <div className="concert-edition__actions">
              <Button href={publicHref(`/concerts/${current.id}`)} variant="primary" showArrow>
                <HomeCopy sourceKey="home.concertProgram.detailCtaLabel" text={detailButtonLabel} />
              </Button>
              <ConcertBookingLink concert={current} />
              <Button href={publicHref('/concerts')} showArrow={false} variant="secondary">
                <HomeCopy sourceKey="home.concertProgram.desktopConcertsCtaLabel" text={concertButtonLabel} />
              </Button>
            </div>
          </>
        )}
        {visible.length > 1 && (
          <div className="concert-edition__switcher">
            <button type="button" aria-label={english ? 'Previous concert' : '이전 공연 브로슈어'} onClick={() => move(-1)}>←</button>
            {visible.map((concert, number) => (
              <button
                type="button"
                key={concert.id}
                aria-pressed={index === number}
                aria-label={english ? `View concert ${number + 1}, ${concert.title}` : `${number + 1}번 공연 ${concert.title} 보기`}
                onClick={() => setSelected(concert.id)}
              >
                {String(number + 1).padStart(2, '0')}
              </button>
            ))}
            <button type="button" aria-label={english ? 'Next concert' : '다음 공연 브로슈어'} onClick={() => move(1)}>→</button>
          </div>
        )}
      </div>
      {current ? <ConcertFolio key={current.id} concert={current} /> : (
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          action={
            <Button href={publicHref('/concerts')} variant="secondary">
              <HomeCopy sourceKey="home.concertProgram.emptyConcertCtaLabel" text={emptyButtonLabel} />
            </Button>
          }
        />
      )}
    </div>
  )
}
