import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import { workflowCopy, workflowDate, workflowTextLanguage } from '../../components/common/workflowCopy'
import { EditableLayout } from '../../components/site-editor/EditableLayout'
import { FormattedCopy } from '../../components/site-editor/FormattedCopy'
import { useSiteEditor } from '../../components/site-editor/useSiteEditor'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { AnimatedSectionTabs } from '../../components/common/AnimatedSectionTabs'
import { EmptyState } from '../../components/common/EmptyState'
import { FilterSelect } from '../../components/common/FilterSelect'
import { LoadingState } from '../../components/common/LoadingState'
import { OptimizedImage } from '../../components/common/OptimizedImage'
import { SeoHead } from '../../components/common/SeoHead'
import { GalleryViewer } from '../../components/gallery/GalleryViewer'
import {
  getAdjacentMediaId, getGalleryCategoryLabel, getGalleryVideoLinks, getGalleryView, groupPhotoCaptions,
  readGalleryLocation, updateGallerySearch, type GalleryTab,
} from '../../components/gallery/galleryViewModel'
import { useGalleryData } from '../../hooks/usePublicData'
import { usePageCopy } from '../../components/site-editor/usePageCopy'
import { CopyLines } from '../../components/site-editor/SiteCopy'
import type { GalleryImage, Poster, VideoItem } from '../../types/content'
import { formatKoreanDate } from '../../utils/formatDate'
import '../../styles/gallery-page.css'

const tabs = [
  { label: '사진', value: 'photos' as const, id: 'gallery-tab-photos', panelId: 'gallery-panel-photos' },
  { label: '영상', value: 'videos' as const, id: 'gallery-tab-videos', panelId: 'gallery-panel-videos' },
  { label: '포스터', value: 'posters' as const, id: 'gallery-tab-posters', panelId: 'gallery-panel-posters' },
]
type OpenMedia = (id: string, trigger: HTMLButtonElement) => void

function photoIndex(index: number) {
  return String(index + 1).padStart(2, '0')
}

function MediaFigure({ item, photoNumber, sharedCaption = false, poster = false, lead = false, priority = false, onOpen }: {
  item: GalleryImage | Poster
  photoNumber?: string
  sharedCaption?: boolean
  poster?: boolean
  lead?: boolean
  priority?: boolean
  onOpen: OpenMedia
}) {
  const { enabled, language, translate } = useSampleLanguage()
  const english = enabled && language === 'en'
  const { copy: copyText } = useSiteEditor()
  const date = 'taken_at' in item ? item.taken_at : 'concert_date' in item ? item.concert_date : undefined
  const label = workflowCopy(translate, poster ? '{title} 포스터 크게 보기' : '{title} 사진 크게 보기', { title: item.title })
  return (
    <article data-shared={sharedCaption || undefined} className={['gallery-journal__figure', lead ? 'gallery-journal__figure--lead' : '', poster ? 'gallery-journal__figure--poster' : ''].join(' ')}>
      <button
        aria-label={photoNumber ? `${label} · ${photoNumber}` : label}
        className="gallery-journal__media-button"
        id={`gallery-entry-${item.id}`}
        onClick={event => onOpen(item.id, event.currentTarget)}
        type="button"
      >
        <OptimizedImage
          alt={'image_alt' in item ? item.image_alt : workflowCopy(translate, '{title} 포스터', { title: item.title })}
          className={'gallery-journal__image ' + (poster ? 'gallery-journal__image--poster' : lead ? 'gallery-journal__image--wide' : 'gallery-journal__image--photo')}
          fallbackLabel={copyText("gallery", "gallery.fixed.GalleryPage.7f6db8b4d5", "이미지를 불러올 수 없습니다")}
          fallbackVariant={poster ? 'poster' : 'gallery'}
          objectFit="contain"
          priority={priority}
          sizes={poster ? '(min-width: 1200px) 408px, (min-width: 640px) 44vw, calc(100vw - 48px)' : lead ? '(min-width: 1536px) 864px, (min-width: 1200px) 56vw, calc(100vw - 48px)' : '(min-width: 1536px) 472px, (min-width: 640px) 44vw, calc(100vw - 48px)'}
          src={item.image_url}
          transform={{ quality: 84, resize: 'contain', width: lead ? 1600 : 980, widths: [420, 760, 980, 1600] }}
        />
        <span className="gallery-journal__category">
          {photoNumber && <span className="gallery-journal__number">{photoNumber}</span>}
          {!sharedCaption && <span className="gallery-journal__category-name">{'category' in item ? <FormattedCopy page="gallery" id={`gallery.category.${item.category.trim() || 'archive'}`} text={copyText('gallery', `gallery.category.${item.category.trim() || 'archive'}`, getGalleryCategoryLabel(item.category))}>{copyText('gallery', `gallery.category.${item.category.trim() || 'archive'}`, getGalleryCategoryLabel(item.category))}</FormattedCopy> : <FormattedCopy page="gallery" id="gallery.fixed.GalleryPage.6386eae70b" text={copyText("gallery", "gallery.fixed.GalleryPage.6386eae70b", "포스터")}>{copyText("gallery", "gallery.fixed.GalleryPage.6386eae70b", "포스터")}</FormattedCopy>}</span>}
        </span>
        {!sharedCaption && <span className="gallery-journal__media-title" lang={workflowTextLanguage(item.title, english)}>{item.title}</span>}
        {date && !sharedCaption ? <span className="gallery-journal__date">{workflowDate(date, formatKoreanDate(date), english, true)}</span> : null}
        <span className="gallery-journal__media-action">
          <span className="gallery-journal__action-text">
            {!english && (poster ? <FormattedCopy page="gallery" id="gallery.fixed.GalleryPage.6386eae70b" text={copyText("gallery", "gallery.fixed.GalleryPage.6386eae70b", "포스터")}>{copyText("gallery", "gallery.fixed.GalleryPage.6386eae70b", "포스터")}</FormattedCopy> : <FormattedCopy page="gallery" id="gallery.fixed.GalleryPage.1f872b5045" text={copyText("gallery", "gallery.fixed.GalleryPage.1f872b5045", "사진")}>{copyText("gallery", "gallery.fixed.GalleryPage.1f872b5045", "사진")}</FormattedCopy>)}
            <FormattedCopy page="gallery" id="gallery.fixed.GalleryPage.f62132629c" text={copyText("gallery", "gallery.fixed.GalleryPage.f62132629c", " 크게 보기 ")}>{copyText("gallery", "gallery.fixed.GalleryPage.f62132629c", " 크게 보기 ")}</FormattedCopy>
          </span>
          <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M12 3h5v5M17 3l-6 6M3 12v5h5M3 17l6-6" />
          </svg>
        </span>
      </button>
    </article>
  )
}

function VideoFigure({ video, onOpen }: { video: VideoItem; onOpen: OpenMedia }) {
  const { enabled, language, translate } = useSampleLanguage()
  const english = enabled && language === 'en'
  const { copy: copyText } = useSiteEditor()
  const playable = Boolean(getGalleryVideoLinks(video.video_url))
  return (
    <article className="gallery-journal__video">
      <button
        aria-label={workflowCopy(translate, '{title} 영상 보기', { title: video.title })}
        className="gallery-journal__video-thumbnail"
        id={`gallery-entry-${video.id}`}
        disabled={!playable}
        onClick={event => onOpen(video.id, event.currentTarget)}
        type="button"
      >
        <OptimizedImage
          alt={workflowCopy(translate, '{title} 영상 썸네일', { title: video.title })}
          className="gallery-journal__image gallery-journal__image--wide"
          fallbackLabel={copyText("gallery", "gallery.fixed.GalleryPage.9ca78e4ac4", "영상 썸네일을 불러올 수 없습니다")}
          fallbackSrcs={video.thumbnail_fallback_urls}
          objectFit="contain"
          sizes="(min-width: 1536px) 864px, (min-width: 1200px) 56vw, calc(100vw - 48px)"
          src={video.thumbnail_url}
        />
      </button>
      <div className="gallery-journal__video-copy">
        <p className="gallery-journal__category">{<FormattedCopy page="gallery" id="gallery.fixed.GalleryPage.c3c2ad668c" text={copyText("gallery", "gallery.fixed.GalleryPage.c3c2ad668c", "공연 영상")}>{copyText("gallery", "gallery.fixed.GalleryPage.c3c2ad668c", "공연 영상")}</FormattedCopy>}</p>
        <h2 className="gallery-journal__media-title" lang={workflowTextLanguage(video.title, english)}>{video.title}</h2>
        {video.description ? <p className="gallery-journal__description" lang={workflowTextLanguage(video.description, english)}>{video.description}</p> : null}
        {playable ? (
          <button className="gallery-journal__command" onClick={event => onOpen(video.id, event.currentTarget)} type="button">{<FormattedCopy page="gallery" id="gallery.fixed.GalleryPage.5a541f5512" text={copyText("gallery", "gallery.fixed.GalleryPage.5a541f5512", "영상 보기 ")}>{copyText("gallery", "gallery.fixed.GalleryPage.5a541f5512", "영상 보기 ")}</FormattedCopy>}<span aria-hidden="true">↗</span></button>
        ) : <p className="gallery-journal__description">{<FormattedCopy page="gallery" id="gallery.fixed.GalleryPage.5c774429e7" text={copyText("gallery", "gallery.fixed.GalleryPage.5c774429e7", "영상 링크를 확인할 수 없습니다.")}>{copyText("gallery", "gallery.fixed.GalleryPage.5c774429e7", "영상 링크를 확인할 수 없습니다.")}</FormattedCopy>}</p>}
      </div>
    </article>
  )
}

export function GalleryPage() {
  const { copy: copyText } = useSiteEditor()
  const { enabled, language } = useSampleLanguage()
  const english = enabled && language === 'en'
  const t = usePageCopy('gallery')
  const galleryData = useGalleryData()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const { tab, category, mediaId } = readGalleryLocation(searchParams)
  const view = useMemo(() => getGalleryView(galleryData.data, category), [galleryData.data, category])
  const openedFromList = useRef<string | null>(null)
  const items = tab === 'photos' ? view.images : tab === 'videos' ? view.videos : view.posters
  const selectedItem = items.find(item => item.id === mediaId)
  const selectedIndex = items.findIndex(item => item.id === mediaId)
  const selectedIsPlayable = selectedItem && ('video_url' in selectedItem ? Boolean(getGalleryVideoLinks(selectedItem.video_url)) : true)
  const categoryOptions = [{ value: 'all', label: copyText('gallery', 'gallery.options.all', '전체 분류') }, ...view.categories.map(item => ({ ...item, label: copyText('gallery', `gallery.category.${item.value.trim() || 'archive'}`, item.label) }))]
  if (category !== 'all' && !categoryOptions.some(option => option.value === category)) {
    categoryOptions.push({ value: category, label: copyText('gallery', `gallery.category.${category.trim() || 'archive'}`, getGalleryCategoryLabel(category)) + copyText('gallery', 'gallery.options.noResultsSuffix', ' (결과 없음)') })
  }

  // A shared link has no opener to return to. Reveal the matching public item
  // after the dialog releases the page scroll lock. Ordinary opens keep their trigger.
  const returnEntry = useRef<string | null>(null)
  useEffect(() => {
    if (mediaId || !returnEntry.current) return
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(`gallery-entry-${returnEntry.current}`)
      returnEntry.current = null
      if (target) {
        target.focus({ preventScroll: true })
        target.scrollIntoView({ block: 'center', behavior: 'instant' })
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [mediaId])

  const closeDetail = useCallback(() => {
    const next = updateGallerySearch(searchParams, { mediaId: null })
    if (openedFromList.current === next.toString()) {
      openedFromList.current = null
      navigate(-1)
    } else {
      returnEntry.current = selectedIsPlayable ? mediaId : null
      setSearchParams(next, { replace: true, preventScrollReset: true })
    }
  }, [mediaId, navigate, searchParams, selectedIsPlayable, setSearchParams])

  function openMedia(id: string, trigger: HTMLButtonElement) {
    trigger.focus({ preventScroll: true })
    openedFromList.current = updateGallerySearch(searchParams, { mediaId: null }).toString()
    setSearchParams(updateGallerySearch(searchParams, { mediaId: id }), { preventScrollReset: true })
  }

  function changeTab(nextTab: GalleryTab) {
    if (nextTab === tab) return
    setSearchParams(updateGallerySearch(searchParams, { tab: nextTab, mediaId: null }), { preventScrollReset: true })
  }

  function changeCategory(value: string) {
    setSearchParams(updateGallerySearch(searchParams, { category: value, mediaId: null }), { preventScrollReset: true })
  }

  function selectMedia(id: string) {
    if (id !== mediaId) {
      setSearchParams(updateGallerySearch(searchParams, { mediaId: id }), { replace: true, preventScrollReset: true })
    }
  }

  function moveMedia(direction: 'next' | 'previous') {
    if (!mediaId) return
    const nextId = getAdjacentMediaId(items, mediaId, direction)
    if (nextId) selectMedia(nextId)
  }

  const featuredPhotos = category === 'all' ? view.images.slice(0, 2) : []
  const photoGroups = tab === 'photos' ? groupPhotoCaptions(view.images.slice(featuredPhotos.length)) : []

  return (
    <div className="gallery-journal">
      <SeoHead description={copyText("gallery", "gallery.fixed.GalleryPage.1f4da7fcb1", "서울모테트청소년합창단의 공연, 연습, 포스터와 영상 기록을 확인합니다.")} path="/gallery" title={copyText("gallery", "gallery.fixed.GalleryPage.5cd4cd7669", "갤러리")} />
      <div className="gallery-journal__shell">
        <header className="gallery-journal__intro">
          <p className="gallery-journal__eyebrow">{<FormattedCopy page="gallery" id="gallery.fixed.GalleryPage.f34c03131f" text={copyText("gallery", "gallery.fixed.GalleryPage.f34c03131f", "SEOUL MOTET YOUTH CHOIR")}>{copyText("gallery", "gallery.fixed.GalleryPage.f34c03131f", "SEOUL MOTET YOUTH CHOIR")}</FormattedCopy>}</p>
          <div className="gallery-journal__intro-row">
            <EditableLayout id="gallery.intro.title"><h1>{<FormattedCopy page="gallery" id="gallery.title" text={t('title')}>{t('title')}</FormattedCopy>}</h1></EditableLayout>
            <EditableLayout id="gallery.intro.description"><p className="gallery-journal__description"><FormattedCopy page="gallery" id="gallery.description" text={t('description')} lineBreaks><CopyLines text={t('description')} /></FormattedCopy></p></EditableLayout>
          </div>
        </header>

        <div className="gallery-journal__controls">
          <AnimatedSectionTabs activeValue={tab} ariaLabel={copyText("gallery", "gallery.fixed.GalleryPage.07cccb114c", "갤러리 자료")} className="gallery-journal__tabs" onChange={changeTab} tabs={tabs.map(item => ({ ...item, label: t(item.value) }))} />
          <div className="gallery-journal__filter-row">
            {tab === 'photos' ? (
              <FilterSelect className="gallery-journal__select" label={t('category')} onChange={changeCategory} options={categoryOptions} value={category} />
            ) : <span className="gallery-journal__collection-label">{<FormattedCopy page="gallery" id="gallery.fixed.GalleryPage.5e1c40e141" text={copyText("gallery", "gallery.fixed.GalleryPage.5e1c40e141", "전체 ")}>{copyText("gallery", "gallery.fixed.GalleryPage.5e1c40e141", "전체 ")}</FormattedCopy>}{tab === 'videos' ? <FormattedCopy page="gallery" id="gallery.fixed.GalleryPage.be562142ef" text={copyText("gallery", "gallery.fixed.GalleryPage.be562142ef", "영상")}>{copyText("gallery", "gallery.fixed.GalleryPage.be562142ef", "영상")}</FormattedCopy> : <FormattedCopy page="gallery" id="gallery.fixed.GalleryPage.6386eae70b" text={copyText("gallery", "gallery.fixed.GalleryPage.6386eae70b", "포스터")}>{copyText("gallery", "gallery.fixed.GalleryPage.6386eae70b", "포스터")}</FormattedCopy>}</span>}
            <p className="gallery-journal__hint">{tab === 'videos' ? <FormattedCopy page="gallery" id="gallery.videoHint" text={t('videoHint')}>{t('videoHint')}</FormattedCopy> : tab === 'posters' ? <FormattedCopy page="gallery" id="gallery.posterHint" text={t('posterHint')}>{t('posterHint')}</FormattedCopy> : <FormattedCopy page="gallery" id="gallery.photoHint" text={t('photoHint')}>{t('photoHint')}</FormattedCopy>}</p>
          </div>
        </div>

        {galleryData.error ? (
          <div className="gallery-journal__notice" role="status">
            <p>{<FormattedCopy page="gallery" id="gallery.partialError" text={t('partialError')}>{t('partialError')}</FormattedCopy>}</p>
            <button className="gallery-journal__text-button" disabled={galleryData.isLoading} onClick={galleryData.refetch} type="button">{<FormattedCopy page="gallery" id="gallery.retry" text={t('retry')}>{t('retry')}</FormattedCopy>}</button>
          </div>
        ) : null}

        {mediaId && !galleryData.isLoading && !selectedIsPlayable ? (
          <div className="gallery-journal__notice" role="status">
            <p>{selectedItem ? <FormattedCopy page="gallery" id="gallery.videoError" text={t('videoError')}>{t('videoError')}</FormattedCopy> : <FormattedCopy page="gallery" id="gallery.missing" text={t('missing')}>{t('missing')}</FormattedCopy>}</p>
            <button className="gallery-journal__text-button" onClick={closeDetail} type="button">{<FormattedCopy page="gallery" id="gallery.back" text={t('back')}>{t('back')}</FormattedCopy>}</button>
          </div>
        ) : null}

        <section
          aria-busy={galleryData.isLoading}
          aria-labelledby={'gallery-tab-' + tab}
          className="gallery-journal__collection"
          id={'gallery-panel-' + tab}
          role="tabpanel"
          tabIndex={0}
        >
          {galleryData.isLoading && items.length === 0 ? <LoadingState label={t('loading')} /> : null}
          {!galleryData.isLoading && items.length === 0 ? (
            <EmptyState
              action={tab === 'photos' && category !== 'all' ? <button className="gallery-journal__command" onClick={() => changeCategory('all')} type="button">{<FormattedCopy page="gallery" id="gallery.allPhotos" text={t('allPhotos')}>{t('allPhotos')}</FormattedCopy>}</button> : undefined}
              description={tab === 'photos' && category !== 'all' ? t('noCategoryHelp') : galleryData.error ? t('retryHelp') : t('emptyHelp')}
              title={tab === 'photos' && category !== 'all' ? t('noCategory') : tab === 'photos' ? t('noPhotos') : tab === 'videos' ? t('noVideos') : t('noPosters')}
            />
          ) : null}

          {tab === 'photos' && featuredPhotos.length > 0 ? (
            <div className="gallery-journal__photo-lead" data-single={featuredPhotos.length === 1 || undefined}>
              <MediaFigure item={featuredPhotos[0]} photoNumber={photoIndex(0)} lead onOpen={openMedia} priority />
              {featuredPhotos[1] ? <div className="gallery-journal__photo-side">
                <p className="gallery-journal__side-title">{<FormattedCopy page="gallery" id="gallery.sideTitle" text={t('sideTitle')}>{t('sideTitle')}</FormattedCopy>}</p>
                <MediaFigure item={featuredPhotos[1]} photoNumber={photoIndex(1)} onOpen={openMedia} priority />
              </div> : null}
            </div>
          ) : null}
          {photoGroups.map(({ start, sharedCaption, photos }) => {
            const first = photos[0]
            const offset = featuredPhotos.length + start
            return (
              <div className="gallery-journal__series" key={first.id}>
                {sharedCaption && (
                  <div className="gallery-journal__series-heading">
                    <h2 lang={workflowTextLanguage(first.title, english)}>{first.title}</h2>
                    {first.taken_at && <span>{workflowDate(first.taken_at, formatKoreanDate(first.taken_at), english, true)}</span>}
                    <span className="gallery-journal__range">
                      <span>{copyText('gallery', `gallery.category.${first.category.trim() || 'archive'}`, getGalleryCategoryLabel(first.category))}</span>
                      <span aria-hidden="true">
                        {photoIndex(offset)} — {photoIndex(offset + photos.length - 1)}
                      </span>
                    </span>
                  </div>
                )}
                <div className="gallery-journal__photo-grid">
                  {photos.map((item, index) => (
                    <MediaFigure
                      item={item}
                      key={item.id}
                      photoNumber={photoIndex(offset + index)}
                      sharedCaption={sharedCaption}
                      onOpen={openMedia}
                      priority={offset + index < 2}
                    />
                  ))}
                </div>
              </div>
            )
          })}
          {tab === 'videos' && view.videos.length > 0 ? (
            <div className="gallery-journal__videos">
              {view.videos.map(video => <VideoFigure key={video.id} onOpen={openMedia} video={video} />)}
            </div>
          ) : null}
          {tab === 'posters' && view.posters.length > 0 ? (
            <div className="gallery-journal__posters">
              <div className="gallery-journal__poster-grid">
                {view.posters.map(item => <MediaFigure item={item} key={item.id} onOpen={openMedia} poster />)}
              </div>
              <aside className="gallery-journal__poster-note">
                <h2>{<FormattedCopy page="gallery" id="gallery.posterTitle" text={t('posterTitle')}>{t('posterTitle')}</FormattedCopy>}</h2>
                <p><FormattedCopy page="gallery" id="gallery.posterDescription" text={t('posterDescription')} lineBreaks><CopyLines text={t('posterDescription')} /></FormattedCopy></p>
              </aside>
            </div>
          ) : null}
        </section>
      </div>
      {selectedItem && selectedIsPlayable ? (
        <GalleryViewer
          count={items.length}
          index={selectedIndex}
          item={selectedItem}
          onClose={closeDetail}
          onMove={moveMedia}
          onSelect={selectMedia}
          thumbnails={tab === 'photos' ? view.images : tab === 'posters' ? view.posters : undefined}
        />
      ) : null}
    </div>
  )
}
