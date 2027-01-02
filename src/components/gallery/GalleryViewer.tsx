import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import { workflowCopy, workflowDate, workflowTextLanguage } from '../common/workflowCopy'
import { FormattedCopy } from '../site-editor/FormattedCopy'
import { useSiteEditor } from '../site-editor/useSiteEditor'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { TransitionLink } from '../common/TransitionLink'
import { GalleryImagePanel } from './GalleryImagePanel'
import '../../styles/gallery-viewer.css'

import { PublicCopyButton } from '../common/PublicCopyButton'
import { OptimizedImage } from '../common/OptimizedImage'
import type { GalleryImage, Poster, VideoItem } from '../../types/content'
import { formatKoreanDate } from '../../utils/formatDate'
import { getGalleryCategoryLabel, getGalleryVideoLinks } from './galleryViewModel'
import { usePageCopy } from '../site-editor/usePageCopy'

type GalleryViewerProps = {
  item: GalleryImage | Poster | VideoItem
  index: number
  count: number
  thumbnails?: readonly (GalleryImage | Poster)[]
  onSelect?: (id: string) => void
  onClose: () => void
  onMove: (direction: 'next' | 'previous') => void
}

function ThumbnailRail({ entries, index, onSelect }: {
  entries: readonly (GalleryImage | Poster)[]
  index: number
  onSelect: (id: string) => void
}) {
  const t = usePageCopy('gallery')
  const strip = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const rail = strip.current
    const next = rail?.querySelector<HTMLButtonElement>('[aria-current="true"]')
    if (!rail || !next) return
    if (rail.contains(document.activeElement)) next.focus({ preventScroll: true })
    // Only move the thumbnail rail; scrollIntoView would also move the page behind the dialog.
    const reveal = () => rail.scrollTo({ left: next.offsetLeft - (rail.clientWidth - next.offsetWidth) / 2 })
    reveal()
    const resize = new ResizeObserver(reveal)
    resize.observe(rail)
    return () => resize.disconnect()
  }, [index])

  return (
    <div className="gallery-viewer__rail" role="group" aria-label={t('thumbnails')} ref={strip}>
      {entries.map((entry, position) => (
        <button
          aria-current={position === index ? 'true' : undefined}
          aria-label={`${position + 1} / ${entries.length} · ${entry.title}`}
          className="gallery-viewer__thumb"
          data-number={String(position + 1).padStart(2, '0')}
          key={entry.id}
          onClick={() => onSelect(entry.id)}
          tabIndex={position === index ? 0 : -1}
          type="button"
        >
          <OptimizedImage
            alt=""
            decorative
            className="gallery-viewer__print"
            objectFit="contain"
            sizes="76px"
            src={entry.image_url}
            transform={{ quality: 72, resize: 'contain', width: 160, widths: [80, 160] }}
          />
        </button>
      ))}
    </div>
  )
}

export function GalleryViewer({ item, index, count, thumbnails, onSelect, onClose, onMove }: GalleryViewerProps) {
  const { copy: copyText } = useSiteEditor()
  const t = usePageCopy('gallery')
  const { enabled, language, translate } = useSampleLanguage()
  const english = enabled && language === 'en'
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [focusMode, setFocusMode] = useState(false)
  const focusLabel = t(focusMode ? 'leaveFocus' : 'focusView')
  const video = 'video_url' in item ? getGalleryVideoLinks(item.video_url) : null
  const date = 'taken_at' in item ? item.taken_at : 'concert_date' in item ? item.concert_date : undefined
  const description = 'description' in item ? item.description : ''
  const category = 'category' in item ? getGalleryCategoryLabel(item.category) : video ? '공연 영상' : '포스터'
  const hasDetails = Boolean(description || video || ('concert_id' in item && item.concert_id))
  const categoryKey = `gallery.category.${'category' in item ? item.category.trim() || 'archive' : video ? 'video' : 'poster'}`

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const oldOverflow = document.body.style.overflow
    const oldPadding = document.body.style.paddingRight
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${Number.parseFloat(getComputedStyle(document.body).paddingRight) + scrollbarWidth}px`
    }
    document.body.style.overflow = 'hidden'
    dialog.showModal()
    dialog.querySelector<HTMLButtonElement>('[data-gallery-close]')?.focus({ preventScroll: true })
    return () => {
      dialog.close()
      document.body.style.overflow = oldOverflow
      document.body.style.paddingRight = oldPadding
      const target = returnFocus?.isConnected ? returnFocus : document.getElementById('main-content')
      target?.focus({ preventScroll: true })
    }
  }, [])

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    // Advancing from the zoom controls remounts the media, not the entire dialog.
    if (dialog?.open && !dialog.contains(document.activeElement)) {
      const target = dialog.querySelector<HTMLElement>('.gallery-viewer__canvas') ?? dialog.querySelector<HTMLElement>('[data-gallery-close]')
      target?.focus({ preventScroll: true })
    }
  }, [item.id])

  return (
    <dialog
      aria-labelledby={titleId}
      className="gallery-viewer"
      data-focus={focusMode || undefined}
      data-media={video ? 'video' : 'image'}
      onCancel={event => { event.preventDefault(); onClose() }}
      onKeyDown={event => {
        if (event.key === 'Tab') {
          const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not([disabled]):not([tabindex="-1"]), a[href], iframe, [tabindex="0"]',
          )).filter(element => element.getClientRects().length)
          const first = controls[0], last = controls.at(-1)
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
        }
        if (event.altKey || event.ctrlKey || event.metaKey) return
        if (!video && count > 1 && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
          event.preventDefault()
          onMove(event.key === 'ArrowRight' ? 'next' : 'previous')
        }
      }}
      ref={dialogRef}
    >
      <div className="gallery-viewer__layout">
        <header className="gallery-viewer__header">
          <div className="gallery-viewer__heading">
            <div className="gallery-viewer__caption">
              {'parent_category' in item && item.parent_category
                ? translate(item.parent_category, `gallery.collection.${item.parent_category}`)
                : <FormattedCopy page="gallery" id={categoryKey} text={copyText('gallery', categoryKey, category)}>{copyText('gallery', categoryKey, category)}</FormattedCopy>}
              {date ? ` · ${workflowDate(date, formatKoreanDate(date), english, true)}` : ''}
            </div>
            <h2 id={titleId} lang={workflowTextLanguage(item.title, english)}>{item.title}</h2>
          </div>
          {!video && count > 1 && (
            <p className="gallery-viewer__position" aria-live="polite" aria-atomic="true">
              <span>{String(index + 1).padStart(2, '0')}</span>
              <span className="gallery-viewer__track" aria-hidden="true">
                <span style={{ transform: `scaleX(${(index + 1) / count})` }} />
              </span>
              <span className="gallery-viewer__slash"> / </span>
              <span>{String(count).padStart(2, '0')}</span>
            </p>
          )}
          {!focusMode && (
            <PublicCopyButton
              compact
              key={item.id}
              target={{ type: 'gallery', tab: video ? 'videos' : 'category' in item ? 'photos' : 'posters', id: item.id }}
            />
          )}
          {!video && (
            <button
              aria-label={focusLabel}
              aria-pressed={focusMode}
              className="gallery-viewer__focus"
              onClick={() => setFocusMode(value => !value)}
              title={focusLabel}
              type="button"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d={focusMode ? 'M3 8h5V3m8 0v5h5M8 21v-5H3m18 0h-5v5' : 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6'} />
              </svg>
            </button>
          )}
          <button aria-label={t('closeViewer')} data-gallery-close onClick={onClose} title={t('close')} type="button">
            <svg viewBox="0 0 24 24" aria-hidden="true" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M5 5l14 14m0-14L5 19" />
            </svg>
          </button>
        </header>
        <div className="gallery-viewer__stage">
          {video ? (
            <div className="gallery-viewer__video">
              <iframe
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                key={item.id}
                referrerPolicy="strict-origin-when-cross-origin"
                src={video.embed}
                title={workflowCopy(translate, '{title} 영상', { title: item.title })}
              />
            </div>
          ) : 'image_url' in item ? (
            <GalleryImagePanel item={item} key={item.id} count={count} onMove={onMove} />
          ) : null}
          {!video && count > 1 && (
            <nav aria-label={copyText('gallery', 'gallery.fixed.GalleryViewer.654cac2e51', '확대 자료 탐색')} className="gallery-viewer__navigation">
              {(['previous', 'next'] as const).map(direction => (
                <button
                  aria-label={direction === 'previous'
                    ? copyText('gallery', 'gallery.fixed.GalleryViewer.07a39517cc', '이전 자료')
                    : copyText('gallery', 'gallery.fixed.GalleryViewer.3fd798379d', '다음 자료')}
                  key={direction}
                  onClick={() => onMove(direction)}
                  title={t(direction)}
                  type="button"
                >
                  <svg aria-hidden="true" width="26" height="20" viewBox="0 0 26 20" fill="none" stroke="currentColor" strokeWidth="1.4">
                    <path d={direction === 'previous' ? 'M24 10H2l8-8M2 10l8 8' : 'M2 10h22l-8-8m8 8-8 8'} />
                  </svg>
                </button>
              ))}
            </nav>
          )}
        </div>
        {hasDetails && !focusMode && (
          <div className="gallery-viewer__details" key={item.id}>
            {description ? <p className="gallery-viewer__description" lang={workflowTextLanguage(description, english)}>{description}</p> : null}
            {'concert_id' in item && item.concert_id ? <TransitionLink to={`/concerts/${encodeURIComponent(item.concert_id)}`}>{<FormattedCopy page="gallery" id="gallery.relatedConcert" text={t('relatedConcert')}>{t('relatedConcert')}</FormattedCopy>} <span aria-hidden="true">→</span></TransitionLink> : null}
            {video ? <a href={video.external} rel="noreferrer noopener" target="_blank">{<FormattedCopy page="gallery" id="gallery.youtube" text={t('youtube')}>{t('youtube')}</FormattedCopy>} <span aria-hidden="true">→</span></a> : null}
          </div>
        )}
        {!video && !focusMode && thumbnails && onSelect && thumbnails.length > 1 && (
          <ThumbnailRail entries={thumbnails} index={index} onSelect={onSelect} />
        )}
      </div>
    </dialog>
  )
}
