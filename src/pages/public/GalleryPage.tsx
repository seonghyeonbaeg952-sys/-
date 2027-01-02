import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import { translateEnglish } from '../../features/sample-language/englishRegistry'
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
  albumEntryId, getAdjacentMediaId, getGalleryCategoryLabel, getGalleryVideoLinks, getGalleryView,
  readGalleryLocation, updateGallerySearch, type GalleryTab, type PhotoAlbum,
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

function MediaFigure({ item, photoNumber, remaining = 0, priority = false, onOpen }: {
  item: GalleryImage | Poster
  photoNumber?: number
  remaining?: number
  priority?: boolean
  onOpen: OpenMedia
}) {
  const { enabled, language, translate } = useSampleLanguage()
  const english = enabled && language === 'en'
  const { copy: copyText } = useSiteEditor()
  const poster = !('category' in item)
  const date = 'concert_date' in item ? item.concert_date : undefined
  const label = workflowCopy(translate, poster ? '{title} 포스터 크게 보기' : '{title} 사진 크게 보기', { title: item.title })
  const moreLabel = english ? `Open ${remaining} more photos` : `사진 ${remaining}장 더 보기`
  return (
    <article className={poster ? 'gallery-journal__figure gallery-journal__figure--poster' : 'gallery-journal__figure'}>
      <button
        aria-label={remaining ? `${item.title} · ${moreLabel}` : photoNumber ? `${label} · ${photoNumber}` : label}
        aria-haspopup="dialog"
        className="gallery-journal__media-button"
        id={`gallery-entry-${item.id}`}
        onClick={event => onOpen(item.id, event.currentTarget)}
        type="button"
      >
        <OptimizedImage
          alt={'image_alt' in item ? item.image_alt : workflowCopy(translate, '{title} 포스터', { title: item.title })}
          className={'gallery-journal__image ' + (poster ? 'gallery-journal__image--poster' : 'gallery-journal__image--photo')}
          fallbackLabel={copyText("gallery", "gallery.fixed.GalleryPage.7f6db8b4d5", "이미지를 불러올 수 없습니다")}
          fallbackVariant={poster ? 'poster' : 'gallery'}
          objectFit={poster ? 'contain' : 'cover'}
          priority={priority}
          sizes={poster ? '(min-width: 1440px) 320px, (min-width: 1100px) 24vw, (min-width: 700px) 32vw, 48vw' : '(min-width: 1440px) 304px, (min-width: 900px) 24vw, 50vw'}
          src={item.image_url}
          transform={{ quality: 84, resize: 'contain', width: 980, widths: [420, 760, 980, 1600] }}
        />
        {remaining > 0 && (
          <span className="gallery-journal__more" aria-hidden="true">+{remaining}</span>
        )}
        {poster && <PosterCaption title={item.title} date={date} english={english} />}
      </button>
    </article>
  )
}

function PosterCaption({ title, date, english }: { title: string; date?: string; english: boolean }) {
  const [name, ...rest] = title.split(' · ')
  // Allow narrow captions to wrap the compound name at a word boundary.
  const breakAt = name.indexOf('청소년합창단')
  const subtitle = rest.join(' · ')
  return (
    <span className="gallery-journal__poster-caption" lang={workflowTextLanguage(title, english)}>
      <span className="gallery-journal__media-title">
        {breakAt > 0 ? <>{name.slice(0, breakAt)}<wbr />{name.slice(breakAt)}</> : name}
      </span>
      {date && <time dateTime={date}>{workflowDate(date, date.replaceAll('-', '. '), english)}</time>}
      {subtitle && <span className="gallery-journal__poster-subtitle">{subtitle}</span>}
    </span>
  )
}

function AlbumPreview({ album, priority, onOpen }: {
  album: PhotoAlbum
  priority: boolean
  onOpen: OpenMedia
}) {
  const { enabled, language } = useSampleLanguage()
  const english = enabled && language === 'en'
  const { title, photos, previews, remaining, date } = album
  const headingId = `album-${photos[0].id}`

  return (
    <section className="gallery-journal__series" aria-labelledby={headingId}>
      <div className="gallery-journal__series-heading">
        <h2 id={headingId} lang={workflowTextLanguage(title, english)}>{title}</h2>
        {date && <span>{workflowDate(date, formatKoreanDate(date), english, true)}</span>}
        <span className="gallery-journal__range">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <rect x="7" y="3" width="14" height="14" rx="2" />
            <path d="M3 7v12a2 2 0 0 0 2 2h12M7 14l4-4 3 3 2-2 5 5" />
          </svg>
          {english ? `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}` : `${photos.length}장`}
        </span>
      </div>
      <div className="gallery-journal__photo-grid" data-tiles={previews.length}>
        {previews.map((photo, index) => (
          <MediaFigure
            key={photo.id}
            item={photo}
            photoNumber={index + 1}
            remaining={index === previews.length - 1 ? remaining : 0}
            priority={priority && index < 2}
            onOpen={onOpen}
          />
        ))}
      </div>
    </section>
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
          <button className="gallery-journal__command" onClick={event => onOpen(video.id, event.currentTarget)} type="button">{<FormattedCopy page="gallery" id="gallery.fixed.GalleryPage.5a541f5512" text={copyText("gallery", "gallery.fixed.GalleryPage.5a541f5512", "영상 보기 ")}>{copyText("gallery", "gallery.fixed.GalleryPage.5a541f5512", "영상 보기 ")}</FormattedCopy>}<span aria-hidden="true">→</span></button>
        ) : <p className="gallery-journal__description">{<FormattedCopy page="gallery" id="gallery.fixed.GalleryPage.5c774429e7" text={copyText("gallery", "gallery.fixed.GalleryPage.5c774429e7", "영상 링크를 확인할 수 없습니다.")}>{copyText("gallery", "gallery.fixed.GalleryPage.5c774429e7", "영상 링크를 확인할 수 없습니다.")}</FormattedCopy>}</p>}
      </div>
    </article>
  )
}

export function GalleryPage() {
  const { copy: copyText } = useSiteEditor()
  const { enabled, language, translate } = useSampleLanguage()
  const english = enabled && language === 'en'
  const t = usePageCopy('gallery')
  const galleryData = useGalleryData()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const { tab, category, collection: requestedCollection = '', mediaId } = readGalleryLocation(searchParams)
  const view = useMemo(() => getGalleryView(galleryData.data, category, requestedCollection, translateEnglish), [galleryData.data, category, requestedCollection])
  const { collection } = view
  const openedFromList = useRef<string | null>(null)
  const album = tab === 'photos' && mediaId
    ? view.albums.find(group => group.photos.some(photo => photo.id === mediaId))
    : undefined
  const photos = album?.photos ?? view.images
  const selectedGroup = view.posterSections.find(group => group.kind === searchParams.get('posterGroup'))
  const posters = selectedGroup?.posters ?? view.posters
  const posterLabel = (kind: string) => kind === 'concerts'
    ? (english ? 'Concerts' : '공연')
    : (english ? 'Auditions & Notices' : '단원 모집·안내')
  const items = tab === 'photos' ? photos : tab === 'videos' ? view.videos : posters
  const selectedItem = items.find(item => item.id === mediaId)
  const selectedIndex = items.findIndex(item => item.id === mediaId)
  const selectedIsPlayable = selectedItem && ('video_url' in selectedItem ? Boolean(getGalleryVideoLinks(selectedItem.video_url)) : true)
  const categoryOptions = [
    { value: 'all', label: copyText('gallery', 'gallery.options.allAlbums', '전체 앨범') },
    ...view.categories
      .filter(item => item.value === category)
      .map(item => ({ ...item, label: copyText('gallery', `gallery.category.${item.value}`, item.label) })),
    ...view.allAlbums.map(({ title, value, date }) => ({
      value, label: date ? `${title} · ${workflowDate(date, formatKoreanDate(date), english)}` : title,
    })),
  ]
  if (category !== 'all' && !categoryOptions.some(option => option.value === category)) {
    const missingLabel = translate(category.startsWith('album:') ? '사진 앨범' : getGalleryCategoryLabel(category))
    categoryOptions.push({ value: category, label: missingLabel + copyText('gallery', 'gallery.options.noResultsSuffix', ' (결과 없음)') })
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
      returnEntry.current = selectedIsPlayable && mediaId
        ? album ? albumEntryId(album, mediaId) : mediaId
        : null
      setSearchParams(next, { replace: true, preventScrollReset: true })
    }
  }, [album, mediaId, navigate, searchParams, selectedIsPlayable, setSearchParams])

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

  function changePosterGroup(kind: string) {
    const next = updateGallerySearch(searchParams, { mediaId: null })
    if (kind) next.set('posterGroup', kind)
    else next.delete('posterGroup')
    setSearchParams(next, { preventScrollReset: true })
  }

  function changeCollection(value: string) {
    if (collection === value && category === 'all' && !mediaId) return
    setSearchParams(updateGallerySearch(searchParams, { collection: value }), { preventScrollReset: true })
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

  return (
    <div className="gallery-journal">
      <SeoHead description={copyText("gallery", "gallery.fixed.GalleryPage.1f4da7fcb1", "서울모테트청소년합창단의 공연, 연습, 포스터와 영상 기록을 확인합니다.")} path="/gallery" title={copyText("gallery", "gallery.fixed.GalleryPage.5cd4cd7669", "갤러리")} />
      <div className="gallery-journal__shell">
        <header className="gallery-journal__intro">
          <p className="gallery-journal__eyebrow">{<FormattedCopy page="gallery" id="gallery.fixed.GalleryPage.f34c03131f" text={copyText("gallery", "gallery.fixed.GalleryPage.f34c03131f", "SEOUL MOTET YOUTH CHOIR")}>{copyText("gallery", "gallery.fixed.GalleryPage.f34c03131f", "SEOUL MOTET YOUTH CHOIR")}</FormattedCopy>}</p>
          <div className="gallery-journal__intro-row">
            <EditableLayout id="gallery.intro.title"><h1>{<FormattedCopy page="gallery" id="gallery.title" text={t('title')}>{t('title')}</FormattedCopy>}</h1></EditableLayout>
            <EditableLayout id="gallery.intro.description">
              <p className="gallery-journal__description">
                {tab === 'posters'
                  ? <FormattedCopy page="gallery" id="gallery.posterDescription" text={t('posterDescription')} lineBreaks><CopyLines text={t('posterDescription')} /></FormattedCopy>
                  : <FormattedCopy page="gallery" id="gallery.description" text={t('description')} lineBreaks><CopyLines text={t('description')} /></FormattedCopy>}
              </p>
            </EditableLayout>
          </div>
        </header>

        <div className="gallery-journal__controls">
          <AnimatedSectionTabs activeValue={tab} ariaLabel={copyText("gallery", "gallery.fixed.GalleryPage.07cccb114c", "갤러리 자료")} className="gallery-journal__tabs" onChange={changeTab} tabs={tabs.map(item => ({ ...item, label: t(item.value) }))} />
          {tab === 'posters' ? (
            <div className="gallery-journal__collections gallery-journal__poster-filters" role="group" aria-label={t('posterTitle')}>
              {view.posterSections.length > 1 && ['', ...view.posterSections.map(group => group.kind)].map(kind => (
                <button
                  key={kind}
                  type="button"
                  aria-controls="gallery-panel-posters"
                  aria-pressed={(selectedGroup?.kind ?? '') === kind}
                  onClick={() => changePosterGroup(kind)}
                >
                  {kind ? posterLabel(kind) : (english ? 'All' : '전체')}
                </button>
              ))}
              <span className="sr-only">{t('posterHint')}</span>
            </div>
          ) : (
            <div className="gallery-journal__filter-row">
              {tab === 'photos' ? (
                <FilterSelect className="gallery-journal__select" label={translate('사진 앨범')} onChange={changeCategory} options={categoryOptions} value={category} />
              ) : (
                <span className="gallery-journal__collection-label">
                  <FormattedCopy page="gallery" id="gallery.fixed.GalleryPage.5e1c40e141" text={copyText('gallery', 'gallery.fixed.GalleryPage.5e1c40e141', '전체 ')} />
                  <FormattedCopy page="gallery" id="gallery.fixed.GalleryPage.be562142ef" text={copyText('gallery', 'gallery.fixed.GalleryPage.be562142ef', '영상')} />
                </span>
              )}
              <p className="gallery-journal__hint">
                {tab === 'videos' ? <FormattedCopy page="gallery" id="gallery.videoHint" text={t('videoHint')} /> : <FormattedCopy page="gallery" id="gallery.photoHint" text={t('photoHint')} />}
              </p>
            </div>
          )}
        </div>

        {tab === 'photos' && (view.collections.length > 0 || collection) && (
          <div className="gallery-journal__collections" role="group" aria-label={t('category')}>
            {['', ...view.collections].map(value => (
              <button
                type="button"
                key={value}
                aria-pressed={collection === value}
                aria-controls="gallery-panel-photos"
                onClick={() => changeCollection(value)}
              >
                {value ? translate(value, `gallery.collection.${value}`) : copyText('gallery', 'gallery.options.all', '전체 분류')}
              </button>
            ))}
          </div>
        )}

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
              action={tab === 'photos' && (category !== 'all' || collection) ? <button className="gallery-journal__command" onClick={() => changeCollection('')} type="button">{<FormattedCopy page="gallery" id="gallery.allPhotos" text={t('allPhotos')}>{t('allPhotos')}</FormattedCopy>}</button> : undefined}
              description={tab === 'photos' && (category !== 'all' || collection) ? t('noCategoryHelp') : galleryData.error ? t('retryHelp') : t('emptyHelp')}
              title={tab === 'photos' && (category !== 'all' || collection) ? t('noCategory') : tab === 'photos' ? t('noPhotos') : tab === 'videos' ? t('noVideos') : t('noPosters')}
            />
          ) : null}

          {tab === 'photos' && view.albums.length > 0 && (
            <>
              {t('sideTitle') && <p className="gallery-journal__side-title"><FormattedCopy page="gallery" id="gallery.sideTitle" text={t('sideTitle')}>{t('sideTitle')}</FormattedCopy></p>}
              <div className="gallery-journal__albums">
                {view.albums.map((group, index) => (
                  <AlbumPreview album={group} key={group.value} priority={index === 0} onOpen={openMedia} />
                ))}
              </div>
            </>
          )}
          {tab === 'videos' && view.videos.length > 0 ? (
            <div className="gallery-journal__videos">
              {view.videos.map(video => <VideoFigure key={video.id} onOpen={openMedia} video={video} />)}
            </div>
          ) : null}
          {tab === 'posters' && view.posters.length > 0 ? (
            <section className="gallery-journal__posters" aria-label={t('posterTitle')}>
              {(selectedGroup ? [selectedGroup] : view.posterSections).map(({ kind, posters }, sectionIndex) => (
                <section key={kind} aria-labelledby={`poster-heading-${kind}`}>
                  <h2 id={`poster-heading-${kind}`} className="gallery-journal__poster-heading">
                    {posterLabel(kind)}
                    <span>{posters.length}</span>
                  </h2>
                  <div className="gallery-journal__poster-grid">
                    {posters.map((item, index) => (
                      <MediaFigure item={item} key={item.id} priority={sectionIndex === 0 && index < 2} onOpen={openMedia} />
                    ))}
                  </div>
                </section>
              ))}
            </section>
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
          thumbnails={tab === 'photos' ? photos : tab === 'posters' ? posters : undefined}
        />
      ) : null}
    </div>
  )
}
