import { useId, useState } from 'react'
import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import type { GalleryImage, Poster, VideoItem } from '../../types/content'
import { AnimatedSectionTabs } from '../common/AnimatedSectionTabs'
import { OptimizedImage } from '../common/OptimizedImage'
import { TransitionLink } from '../common/TransitionLink'
import { workflowCopy, workflowTextLanguage } from '../common/workflowCopy'
import { GalleryViewer } from '../gallery/GalleryViewer'
import {
  getAdjacentMediaId,
  getGalleryVideoLinks,
  getGalleryView,
  type GalleryTab,
} from '../gallery/galleryViewModel'
import { usePageCopy } from '../site-editor/usePageCopy'
import { useSiteEditor } from '../site-editor/useSiteEditor'
import '../../styles/gallery-page.css'
import './HomeGallery.css'

type HomeGalleryProps = {
  images: GalleryImage[]
  videos?: VideoItem[]
  posters?: Poster[]
  pending?: boolean
}

const tabs = ['photos', 'videos', 'posters'] as const
const emptyMessages = { photos: 'noPhotos', videos: 'noVideos', posters: 'noPosters' } as const
const thumbnail = { width: 1440, widths: [320, 480, 640, 840, 1080, 1440], quality: 82, resize: 'contain' as const }

function firstFrames<T extends GalleryImage | Poster>(items: T[]) {
  const sources = new Set<string>()
  return items.filter(item => {
    const src = item.image_url.trim()
    if (!src || sources.has(src)) return false
    sources.add(src)
    return true
  }).slice(0, 8)
}

export function HomeGallery({ images, videos = [], posters = [], pending = false }: HomeGalleryProps) {
  const id = useId()
  const t = usePageCopy('gallery')
  const { copy } = useSiteEditor()
  const { enabled, language, translate } = useSampleLanguage()
  const [tab, setTab] = useState<GalleryTab>('photos')
  const [mediaId, setMediaId] = useState<string | null>(null)
  const [leadId, setLeadId] = useState<string | null>(null)
  const view = getGalleryView({ images, videos, posters }, 'all')
  const media = {
    photos: firstFrames(view.images),
    videos: view.videos.filter(video => getGalleryVideoLinks(video.video_url)).slice(0, 8),
    posters: firstFrames(view.posters),
  }
  const items = media[tab]
  const leadIndex = tab === 'photos' ? Math.max(0, items.findIndex(item => item.id === leadId)) : 0
  const lead = items[leadIndex]
  const isSpread = tab === 'photos'
  const frames = isSpread
    ? [...items.slice(leadIndex), ...items.slice(0, leadIndex)].slice(0, 3)
    : items
  const selectedIndex = items.findIndex(item => item.id === mediaId)
  const selected = items[selectedIndex]
  const title = t('title')

  // Keep the flow observer attached, but wait for CMS layout before exposing the hash target.
  if (pending) {
    return <section aria-label={title} aria-busy="true" className="flow-section home-section home-gallery" data-flow-section="home-gallery" />
  }

  return (
    <section aria-labelledby={id} className="flow-section home-section home-gallery" data-flow-section="home-gallery" id="home-gallery">
      <div className="home-gallery__sheet">
        <div className="home-gallery__header">
          <h2 id={id} className="home-gallery__title">{title}</h2>
          <AnimatedSectionTabs
            activeValue={tab}
            ariaLabel={title}
            className="home-gallery__tabs"
            onChange={value => { setMediaId(null); setTab(value) }}
            tabs={tabs.map(value => ({
              value, label: t(value), id: `${id}-tab-${value}`, panelId: `${id}-panel-${value}`,
            }))}
          />
          <TransitionLink className="home-gallery__all" to={`/gallery?tab=${tab}`}>
            {translate('전체 보기')} <span aria-hidden="true">→</span>
          </TransitionLink>
        </div>
        {tabs.map(value => (
          <div
            aria-labelledby={`${id}-tab-${value}`}
            className="home-gallery__panel"
            data-media={value}
            hidden={value !== tab}
            id={`${id}-panel-${value}`}
            key={value}
            role="tabpanel"
          >
            {value === tab && (items.length ? (
              <>
                <ul className="home-gallery__grid" data-frames={frames.length} id={`${id}-frames`}>
                  {frames.map((item, index) => {
                    const video = 'video_url' in item
                    const action = video ? '{title} 영상 보기' : tab === 'photos' ? '{title} 사진 크게 보기' : '{title} 포스터 크게 보기'
                    const label = workflowCopy(translate, action, { title: item.title })
                    return (
                      <li key={item.id}>
                        <button
                          aria-haspopup="dialog"
                          aria-label={`${label} (${(leadIndex + index) % items.length + 1}/${items.length})`}
                          className="home-gallery__open"
                          onClick={event => {
                            event.currentTarget.focus({ preventScroll: true })
                            setMediaId(item.id)
                          }}
                          type="button"
                        >
                          <OptimizedImage
                            alt={'image_alt' in item ? item.image_alt : item.title}
                            className="home-gallery__image"
                            fallbackLabel={copy('gallery', 'gallery.fixed.GalleryPage.7f6db8b4d5', '이미지를 불러올 수 없습니다')}
                            fallbackSrcs={video ? item.thumbnail_fallback_urls : undefined}
                            fallbackVariant={tab === 'posters' ? 'poster' : 'gallery'}
                            objectFit={tab === 'posters' ? 'contain' : 'cover'}
                            sizes={isSpread && (index === 0 || frames.length === 2)
                              ? '(max-width: 719px) 100vw, (max-width: 1440px) 57vw, 816px'
                              : '(max-width: 719px) 47vw, (max-width: 1440px) 30vw, 410px'}
                            src={video ? item.thumbnail_url : item.image_url}
                            transform={video ? undefined : thumbnail}
                          >
                            {video && (
                              <svg className="home-gallery__play" aria-hidden="true" viewBox="0 0 48 48">
                                <circle cx="24" cy="24" r="23" fill="currentColor" />
                                <path d="M20 15 34 24 20 33Z" fill="white" />
                              </svg>
                            )}
                          </OptimizedImage>
                          {tab !== 'photos' && (
                            <span className="home-gallery__caption" lang={workflowTextLanguage(item.title, enabled && language === 'en')}>
                              {item.title}
                            </span>
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
                {isSpread && lead && items.length > 1 && (
                  <div className="home-gallery__controls">
                    {(['previous', 'next'] as const).map(direction => (
                      <button
                        aria-controls={`${id}-frames`}
                        aria-label={t(direction)}
                        data-direction={direction}
                        key={direction}
                        onClick={() => setLeadId(getAdjacentMediaId(items, lead.id, direction))}
                        type="button"
                      >
                        <svg viewBox="0 0 28 52" aria-hidden="true" fill="none" stroke="currentColor">
                          <path d={direction === 'previous' ? 'M26 2 2 26l24 24' : 'M2 2l24 24L2 50'} vectorEffect="non-scaling-stroke" />
                        </svg>
                      </button>
                    ))}
                  </div>
                )}
                {isSpread && lead && (
                  <div className="home-gallery__folio">
                    <div className="home-gallery__legend" aria-live="polite" aria-atomic="true">
                      <span className="home-gallery__number">
                        {String(leadIndex + 1).padStart(2, '0')}<span> / {String(items.length).padStart(2, '0')}</span>
                      </span>
                      <span lang={workflowTextLanguage(lead.title, enabled && language === 'en')}>{lead.title}</span>
                    </div>
                    {items.length > 1 && (
                      <div className="home-gallery__dots" role="group" aria-label={t('photos')}>
                        {items.map((item, index) => (
                          <button
                            aria-controls={`${id}-frames`}
                            aria-current={index === leadIndex ? 'true' : undefined}
                            aria-label={`${index + 1} / ${items.length} · ${item.title}`}
                            className="home-gallery__dot"
                            key={item.id}
                            onClick={() => setLeadId(item.id)}
                            type="button"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <p className="home-gallery__empty" role="status">{t(emptyMessages[tab])}</p>
            ))}
          </div>
        ))}
      </div>
      {selected && (
        <GalleryViewer
          count={items.length}
          index={selectedIndex}
          item={selected}
          onClose={() => setMediaId(null)}
          onMove={direction => setMediaId(getAdjacentMediaId(items, selected.id, direction))}
        />
      )}
    </section>
  )
}
