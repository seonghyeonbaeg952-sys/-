import { useSiteEditor } from '../site-editor/useSiteEditor'
import { SiteImage } from '../../features/site-photos/SiteImage'
import { HomeCopy } from './HomeCopy'
import { SiteCopy } from '../site-editor/SiteCopy'
import { useEffect, useId, useMemo, useState } from 'react'

import { HOME_DESKTOP_HERO_IMAGE_SIZES, HOME_DESKTOP_HERO_IMAGE_TRANSFORM, HOME_HERO_REFERENCE_COPY } from '../../constants/homeHeroReference'
import { choirName } from '../../lib/publicSearch'
import type { HeroSlide } from '../../types/content'
import { Button } from '../common/Button'
import { Container } from '../common/Container'
import { OptimizedImage } from '../common/OptimizedImage'
import { Reveal } from '../common/Reveal'
import { getStorageImageUrl } from '../../utils/supabaseImage'
import { useHomeResponsiveViewport } from './useHomeResponsiveViewport'
import { HomeHeroPoster } from './HomeHeroPoster'
import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'

type HomeHeroSlideshowProps = {
  description?: string
  intervalMs?: number
  mottoChips?: readonly string[]
  slides: HeroSlide[]
}

type SlideState = {
  activeIndex: number
  shownIndex: number
  previousPhoto?: number
  phase: 'idle' | 'loading' | 'out' | 'in'
}

const recruitmentDurationMs = 10_000

function isRecruitmentPoster(slide: HeroSlide | undefined) {
  return slide?.poster_only === true && slide.poster_href === '/join?section=contact#application'
}

function heroImageAlt(slide: HeroSlide, language: 'ko' | 'en') {
  const description = slide.image_alt?.trim()
  // The original performance caption also accompanies a posed group portrait.
  if (description === '함께 노래하는 서울모테트청소년합창단의 공연 장면'
    || description === 'Seoul Motet Youth Choir singing together in concert') {
    return language === 'en'
      ? 'Members of Seoul Motet Youth Choir in concert attire'
      : '공연복을 입고 함께 선 서울모테트청소년합창단 단원들'
  }
  return description || slide.title?.trim() || (language === 'en' ? 'Seoul Motet Youth Choir' : '서울모테트청소년합창단')
}

// The selected tab can change while the browser is still loading its photo.
// Keep the last complete frame visible, including through fast successive taps.
function selectSlide(current: SlideState, next: number, count: number): SlideState {
  const activeIndex = (next + count) % count
  if (activeIndex === current.activeIndex) return current
  const shownIndex = current.shownIndex % count
  // Reversing a normal photo transition reuses the already loaded image.
  if (activeIndex === current.previousPhoto) {
    return { activeIndex, shownIndex: activeIndex, previousPhoto: shownIndex, phase: 'idle' }
  }
  return { activeIndex, shownIndex, phase: activeIndex === shownIndex ? 'idle' : 'loading' }
}

function revealLoadedSlide(current: SlideState, slides: HeroSlide[], reduceMotion: boolean): SlideState {
  const { shownIndex, activeIndex } = current
  const from = slides[shownIndex]
  const to = slides[activeIndex]
  const fade = (isRecruitmentPoster(from) && !to?.poster_only)
    || (!from?.poster_only && isRecruitmentPoster(to))
  if (!reduceMotion && fade) {
    return { ...current, phase: 'out' }
  }
  // Leave the standard CSS transition in charge for the photo sequence.
  return {
    activeIndex, shownIndex: activeIndex, phase: 'idle',
    previousPhoto: !from?.poster_only && !to?.poster_only ? shownIndex : undefined,
  }
}

const fallbackSlide: HeroSlide = {
  id: 'hero-fallback',
  title: 'SEOUL MOTET YOUTH CHOIR',
  subtitle: HOME_HERO_REFERENCE_COPY.eyebrow,
  description: HOME_HERO_REFERENCE_COPY.description,
  image_url: '',
  image_alt: '서울모테트청소년합창단 공연 이미지',
  primary_cta_label: HOME_HERO_REFERENCE_COPY.primaryCta.label,
  primary_cta_href: HOME_HERO_REFERENCE_COPY.primaryCta.href,
  secondary_cta_label: HOME_HERO_REFERENCE_COPY.secondaryCta.label,
  secondary_cta_href: HOME_HERO_REFERENCE_COPY.secondaryCta.href,
  display_order: 1,
  is_visible: true,
}

const heroPaperPieceIds = [
  1, 2, 3, 4,
  5, 6, 7, 8,
  9, 10, 11, 12,
  13, 14, 15, 16,
  17, 18, 19, 20,
  21, 22, 23, 24,
  25, 26,
] as const
const warmedHeroImageUrls = new Set<string>()
const warmingHeroImages = new Map<string, HTMLImageElement>()

function renderHeroTitleLine(line: string) {
  const normalized = line.trim().toUpperCase()

  if (!['SEOUL', 'MOTET', 'YOUTH', 'CHOIR'].includes(normalized)) {
    return line
  }

  return (
    <>
      <span className="smyc-wordmark-initial">{line.slice(0, 1)}</span>
      {line.slice(1)}
    </>
  )
}

function getExternalImageOrigin(imageUrl: string) {
  if (typeof window === 'undefined') {
    return ''
  }

  try {
    const parsedUrl = new URL(imageUrl, window.location.href)

    return parsedUrl.origin === window.location.origin ? '' : parsedUrl.origin
  } catch {
    return ''
  }
}

function hasHeadLink(rel: string, href: string) {
  if (typeof document === 'undefined') {
    return true
  }

  return Array.from(document.head.querySelectorAll<HTMLLinkElement>(`link[rel="${rel}"]`)).some(
    (link) => link.href === href || link.getAttribute('href') === href,
  )
}

function addPreconnectLink(href: string) {
  const rel = 'preconnect'

  if (typeof document === 'undefined' || hasHeadLink(rel, href)) {
    return
  }

  const link = document.createElement('link')
  link.rel = rel
  link.href = href
  document.head.append(link)
}

function warmHeroImage(imageUrl: string, useOriginalImage: boolean) {
  const normalizedUrl = imageUrl.trim()

  if (!normalizedUrl || typeof window === 'undefined') {
    return
  }

  const { width: maxWidth, widths, quality, resize } = HOME_DESKTOP_HERO_IMAGE_TRANSFORM
  const targetWidth = Math.min(maxWidth, Math.max(widths[0], window.innerWidth * window.devicePixelRatio))
  const preloadWidth = widths.find((width) => width >= targetWidth) ?? maxWidth
  const warmedUrl = useOriginalImage
    ? normalizedUrl
    : getStorageImageUrl(normalizedUrl, {
        quality,
        resize,
        width: preloadWidth,
      })

  if (warmedHeroImageUrls.has(warmedUrl)) {
    return
  }

  const externalOrigin = getExternalImageOrigin(warmedUrl)

  if (externalOrigin) {
    addPreconnectLink(externalOrigin)
  }

  const image = new Image()
  image.decoding = 'async'
  image.fetchPriority = 'low'
  image.onload = image.onerror = () => {
    warmingHeroImages.delete(warmedUrl)
  }
  image.src = warmedUrl

  warmedHeroImageUrls.add(warmedUrl)
  warmingHeroImages.set(warmedUrl, image)
}

function shouldSkipBackgroundImageWarmup() {
  if (typeof navigator === 'undefined') {
    return false
  }

  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection

  return connection?.saveData === true
}

function scheduleIdleTask(callback: () => void) {
  const idleWindow = window as typeof window & {
    cancelIdleCallback?: (handle: number) => void
    requestIdleCallback?: (
      callback: () => void,
      options?: { timeout: number },
    ) => number
  }

  if (idleWindow.requestIdleCallback) {
    const handle = idleWindow.requestIdleCallback(callback, { timeout: 1400 })

    return () => idleWindow.cancelIdleCallback?.(handle)
  }

  const handle = window.setTimeout(callback, 500)

  return () => window.clearTimeout(handle)
}

function usePrefersReducedMotion() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const updatePreference = () => setPrefersReducedMotion(query.matches)

    updatePreference()
    query.addEventListener('change', updatePreference)

    return () => {
      query.removeEventListener('change', updatePreference)
    }
  }, [])

  return prefersReducedMotion
}

function useDocumentVisibility() {
  const [isDocumentVisible, setIsDocumentVisible] = useState(() => {
    if (typeof document === 'undefined') {
      return true
    }

    return !document.hidden
  })

  useEffect(() => {
    const updateVisibility = () => setIsDocumentVisible(!document.hidden)

    document.addEventListener('visibilitychange', updateVisibility)

    return () => {
      document.removeEventListener('visibilitychange', updateVisibility)
    }
  }, [])

  return isDocumentVisible
}

function ChevronIcon({ direction }: { direction: 'next' | 'previous' }) {
  return (
    <svg aria-hidden="true" className="size-3.5" fill="none" viewBox="0 0 24 24">
      <path
        d={direction === 'next' ? 'm9 5 7 7-7 7' : 'm15 5-7 7 7 7'}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  )
}

function PlaybackIcon({ isPaused }: { isPaused: boolean }) {
  return (
    <svg aria-hidden="true" className="size-3.5" fill="currentColor" viewBox="0 0 24 24">
      {isPaused ? (
        <path d="M8 5.4v13.2c0 .8.9 1.3 1.6.8l9.2-6.6c.6-.4.6-1.2 0-1.6L9.6 4.6C8.9 4.1 8 4.6 8 5.4z" />
      ) : (
        <path d="M7 5.5c0-.8.6-1.5 1.5-1.5S10 4.7 10 5.5v13c0 .8-.6 1.5-1.5 1.5S7 19.3 7 18.5v-13zm7 0c0-.8.6-1.5 1.5-1.5S17 4.7 17 5.5v13c0 .8-.6 1.5-1.5 1.5S14 19.3 14 18.5v-13z" />
      )}
    </svg>
  )
}

function MottoChips({ chips }: { chips: readonly string[] }) {
  const { copy: copyText } = useSiteEditor()
  const { translate } = useSampleLanguage()
  return (
    <div aria-label={copyText("home", "home.fixed.HomeHeroSlideshow.e03b479e2d", "합창단 핵심 가치")} className="home-hero-motto-chips">
      {chips.map((chip, index) => (
        <span className="home-hero-motto-chip" key={chip}>
          <HomeCopy sourceKey={`home.heroSupplement.mottoChips.${index + 1}`} text={translate(chip)} />
        </span>
      ))}
    </div>
  )
}

export function HomeHeroSlideshow({
  description = HOME_HERO_REFERENCE_COPY.description,
  intervalMs = 5000,
  mottoChips = HOME_HERO_REFERENCE_COPY.mottoChips,
  slides,
}: HomeHeroSlideshowProps) {
  const { copy: copyText } = useSiteEditor()
  const { language, translate } = useSampleLanguage()
  const [{ activeIndex, shownIndex, previousPhoto, phase }, setSlide] = useState<SlideState>({
    activeIndex: 0,
    shownIndex: 0,
    phase: 'idle',
  })
  const carouselId = useId()
  const [isUserPaused, setIsUserPaused] = useState(false)
  const [failedImageIds, setFailedImageIds] = useState<Set<string>>(() => new Set())
  const isDocumentVisible = useDocumentVisibility()
  const prefersReducedMotion = usePrefersReducedMotion()
  // A width-only srcset undersamples a landscape photo covering a tall hero.
  // Keep the same CMS original on smaller screens and desktop selection intact.
  const viewport = useHomeResponsiveViewport()
  const useOriginalImage = viewport !== 'desktop'
  const visibleSlides = useMemo(() => {
    return [...slides]
      .filter((slide) => slide.is_visible && slide.image_url.trim() && !failedImageIds.has(slide.id))
      .sort((first, second) => first.display_order - second.display_order)
  }, [slides, failedImageIds])

  const renderedSlides = useMemo(() => {
    return visibleSlides.length > 0 ? visibleSlides : [fallbackSlide]
  }, [visibleSlides])
  const hasMultipleSlides = renderedSlides.length > 1
  const safeActiveIndex = activeIndex % renderedSlides.length
  const displayedIndex = shownIndex % renderedSlides.length
  const posterOnly = renderedSlides[displayedIndex].poster_only === true
  const durationMs = isRecruitmentPoster(renderedSlides[displayedIndex]) ? recruitmentDurationMs : intervalMs
  const isAutoplayPaused = isUserPaused || prefersReducedMotion
  const isTimerRunning = hasMultipleSlides && isDocumentVisible && !isAutoplayPaused
    && phase !== 'loading' && phase !== 'out'
  const playbackLabel = language === 'en'
    ? isUserPaused ? 'Resume hero slideshow autoplay' : 'Pause hero slideshow autoplay'
    : isUserPaused ? 'Hero 슬라이드 자동 재생 시작' : 'Hero 슬라이드 자동 재생 일시정지'
  useEffect(() => {
    if (
      !hasMultipleSlides ||
      !isDocumentVisible ||
      prefersReducedMotion ||
      shouldSkipBackgroundImageWarmup()
    ) {
      return
    }

    const nextSlide = renderedSlides[(safeActiveIndex + 1) % renderedSlides.length]

    if (nextSlide?.poster_only || !nextSlide?.image_url || failedImageIds.has(nextSlide.id)) {
      return
    }

    return scheduleIdleTask(() => warmHeroImage(nextSlide.image_url, useOriginalImage))
  }, [
    failedImageIds,
    hasMultipleSlides,
    isDocumentVisible,
    prefersReducedMotion,
    renderedSlides,
    safeActiveIndex,
    useOriginalImage,
  ])

  // The old frame stays intact until the selected image has actually loaded.
  // An interrupted transition must never promote an obsolete selection.
  useEffect(() => {
    if (phase !== 'out') return
    const timer = window.setTimeout(() => {
      setSlide(current => current.phase === 'out' && current.activeIndex === activeIndex
        ? { ...current, shownIndex: activeIndex, phase: 'in' }
        : current)
    }, prefersReducedMotion ? 0 : 300)
    return () => window.clearTimeout(timer)
  }, [activeIndex, phase, prefersReducedMotion])

  useEffect(() => {
    if (!isTimerRunning) return
    const timer = window.setTimeout(() => {
      setSlide(current => selectSlide(current, current.activeIndex + 1, renderedSlides.length))
    }, durationMs)
    return () => window.clearTimeout(timer)
  }, [displayedIndex, durationMs, isTimerRunning, renderedSlides.length])

  const goToSlide = (nextIndex: number) => {
    setSlide(current => selectSlide(current, nextIndex, renderedSlides.length))
  }

  function skipUnavailable(slide: HeroSlide) {
    setFailedImageIds(current => new Set(current).add(slide.id))
    setSlide({ activeIndex: 0, shownIndex: 0, phase: 'idle' })
  }

  return (
    <section
      aria-label={copyText("home", "home.fixed.HomeHeroSlideshow.de3d95d04b", "홈 메인 비주얼")}
      className="flow-section home-hero-section relative isolate overflow-hidden bg-navy-midnight text-bg-warm-white"
      data-flow-section="hero"
      data-poster-only={posterOnly || undefined}
      data-hero-fade={phase === 'out' || phase === 'in' ? phase : undefined}
    >
      <div className="absolute inset-0 bg-linear-to-br from-navy-midnight via-navy-deep to-navy-midnight" />
      <div aria-hidden="true" className="spotlight-glow home-spotlight-glow" />
      <div aria-hidden="true" className="stage-staff-lines stage-staff-lines-hero" />

      {renderedSlides.map((slide, index) => {
        const isActive = index === safeActiveIndex
        const imageAlt = heroImageAlt(slide, language)
        const isOnScreen = index === displayedIndex
        const isPrioritySlide = index === 0
        const hasImage =
          Boolean(slide.image_url) &&
          !failedImageIds.has(slide.id) &&
          (isActive || isOnScreen || index === previousPhoto)

        return (
          <div
            aria-hidden={!isActive}
            id={hasMultipleSlides ? `${carouselId}-slide-${index}` : undefined}
            role={hasMultipleSlides ? 'tabpanel' : undefined}
            aria-label={hasMultipleSlides ? imageAlt : undefined}
            className={[
              'home-hero-slide absolute inset-0 motion-reduce:transition-none',
              isOnScreen ? 'home-hero-slide-active' : '',
              slide.poster_only ? 'home-hero-slide-poster' : '',
            ].join(' ')}
            key={slide.id}
            onLoadCapture={event => {
              if (!isActive || !(event.target instanceof HTMLImageElement)) return
              setSlide(current => current.phase === 'loading' && current.activeIndex === index
                ? revealLoadedSlide(current, renderedSlides, prefersReducedMotion)
                : current)
            }}
          >
            {/* The tab panel already announces the image description. */}
            {hasImage && slide.poster_only ? (
              <HomeHeroPoster
                slide={slide}
                alt={imageAlt}
                priority={isPrioritySlide}
                interactive={isOnScreen && isActive}
                onFocus={() => setIsUserPaused(true)}
                onError={() => skipUnavailable(slide)}
              />
            ) : hasImage ? (
              <div aria-hidden="true" className="size-full">
                <OptimizedImage
                  alt={imageAlt}
                  className="home-hero-background-image absolute inset-0 size-full !bg-none"
                  fallbackVariant="hero"
                  imageClassName="object-center"
                  loading={isPrioritySlide ? 'eager' : 'lazy'}
                  objectFit="cover"
                  onError={() => skipUnavailable(slide)}
                  priority={isPrioritySlide}
                  sizes={HOME_DESKTOP_HERO_IMAGE_SIZES}
                  src={slide.image_url}
                  transform={useOriginalImage ? undefined : HOME_DESKTOP_HERO_IMAGE_TRANSFORM}
                />
              </div>
            ) : null}
          </div>
        )
      })}

      <div aria-hidden="true" className="home-hero-overlay absolute inset-0" />
      <div aria-hidden="true" className="home-hero-paper-transition">
        {heroPaperPieceIds.map((pieceId) => (
          <span
            className={`home-hero-paper-piece home-hero-paper-piece--${pieceId}`}
            data-paper-piece={pieceId}
            key={pieceId}
          >
            {pieceId === 26 ? (
              <SiteImage
                alt=""
                className="home-hero-paper-piece__logo"
                src="/images/brand/smyc-logo-transparent.png"
              />
            ) : null}
          </span>
        ))}
      </div>
      <Container className="home-hero-layout relative z-20">
        <div className="home-hero-copy min-w-0">
          {posterOnly ? (
            <h1 className="sr-only">{choirName[language]}</h1>
          ) : (
            <>
              <Reveal delayMs={0}>
                <div aria-hidden="true" className="mb-6 h-1 w-16 rounded-full bg-gold-warm" />
              </Reveal>
              <Reveal delayMs={80}>
                <h1 className="type-hero-title home-hero-title-en max-w-[12ch] text-bg-warm-white">
                  <span className="sr-only">{choirName[language]}</span>
                  {HOME_HERO_REFERENCE_COPY.titleLines.map((line) => (
                    <span className="block" key={line} aria-hidden="true">
                      {renderHeroTitleLine(line)}
                    </span>
                  ))}
                </h1>
              </Reveal>
              <Reveal delayMs={150}>
                <p className="type-body mt-6 max-w-[560px] text-bg-ivory/88">
                  <SiteCopy page="home" id="home.heroSupplement.fallbackDescription" fallback={description} />
                </p>
              </Reveal>
              <Reveal delayMs={220}>
                <div className="home-hero-cta-row mt-9 grid gap-3 sm:flex sm:flex-wrap">
                  <Button
                    className="w-full sm:w-auto"
                    focusTone="dark"
                    href={HOME_HERO_REFERENCE_COPY.primaryCta.href}
                    size="lg"
                    variant="gold"
                  >
                    {translate(HOME_HERO_REFERENCE_COPY.primaryCta.label)}
                  </Button>
                  <Button
                    className="w-full !border-bg-warm-white/72 !bg-bg-warm-white/[0.07] !text-bg-warm-white hover:!border-bg-warm-white hover:!bg-bg-warm-white/[0.12] hover:!text-gold-soft sm:w-auto"
                    focusTone="dark"
                    href={HOME_HERO_REFERENCE_COPY.secondaryCta.href}
                    size="lg"
                    variant="secondary"
                  >
                    <SiteCopy page="home" id="home.content.hero.secondaryLabel" fallback={HOME_HERO_REFERENCE_COPY.secondaryCta.label} />
                  </Button>
                </div>
              </Reveal>
              <Reveal delayMs={280}>
                <MottoChips chips={mottoChips} />
              </Reveal>
            </>
          )}

            {hasMultipleSlides ? (
              <div className="home-hero-controls">
                <p className="sr-only" aria-live={isAutoplayPaused ? 'polite' : 'off'}>{copyText("home", "home.fixed.HomeHeroSlideshow.34abf64188", "현재 슬라이드 ")}{safeActiveIndex + 1} / {renderedSlides.length}
                </p>
                <div
                  aria-label={copyText("home", "home.fixed.HomeHeroSlideshow.cb6feb0499", "Hero 슬라이드 선택")}
                  className="home-hero-dots"
                  role="tablist"
                >
                  {renderedSlides.map((slide, index) => (
                    <button
                      aria-label={language === 'en' ? `Show hero image ${index + 1}` : `${index + 1}번째 Hero 이미지 보기`}
                      aria-controls={`${carouselId}-slide-${index}`}
                      aria-selected={index === safeActiveIndex}
                      tabIndex={index === safeActiveIndex ? 0 : -1}
                      className={[
                        'home-hero-dot',
                        index === safeActiveIndex ? 'home-hero-dot-active' : '',
                      ].join(' ')}
                      key={slide.id}
                      onClick={() => goToSlide(index)}
                      onFocus={event => {
                        if (event.currentTarget.matches(':focus-visible')) setIsUserPaused(true)
                      }}
                      onKeyDown={event => {
                        const count = renderedSlides.length
                        let next: number
                        switch (event.key) {
                          case 'ArrowLeft': next = (index + count - 1) % count; break
                          case 'ArrowRight': next = (index + 1) % count; break
                          case 'Home': next = 0; break
                          case 'End': next = count - 1; break
                          default: return
                        }
                        event.preventDefault()
                        setIsUserPaused(true)
                        goToSlide(next)
                        document.getElementById(`${carouselId}-tab-${next}`)?.focus({ preventScroll: true })
                      }}
                      id={`${carouselId}-tab-${index}`}
                      role="tab"
                      type="button"
                    />
                  ))}
                </div>
                <div className="home-hero-arrow-group">
                  <button
                    aria-label={playbackLabel}
                    className="home-hero-arrow"
                    disabled={prefersReducedMotion}
                    onClick={() => setIsUserPaused((current) => !current)}
                    type="button"
                  >
                    <PlaybackIcon isPaused={isUserPaused} />
                  </button>
                  <button
                    aria-label={copyText("home", "home.fixed.HomeHeroSlideshow.4d8f6c234d", "이전 Hero 슬라이드 보기")}
                    className="home-hero-arrow"
                    onClick={() => goToSlide(safeActiveIndex - 1)}
                    type="button"
                  >
                    <ChevronIcon direction="previous" />
                  </button>
                  <button
                    aria-label={copyText("home", "home.fixed.HomeHeroSlideshow.55c7f4dc59", "다음 Hero 슬라이드 보기")}
                    className="home-hero-arrow"
                    onClick={() => goToSlide(safeActiveIndex + 1)}
                    type="button"
                  >
                    <ChevronIcon direction="next" />
                  </button>
                </div>
              </div>
            ) : null}
        </div>
      </Container>
      {hasMultipleSlides ? (
        <div
          aria-hidden="true"
          className="home-hero-autoplay-progress"
          data-paused={!isTimerRunning}
        >
          <span
            key={`${displayedIndex}-${isTimerRunning}`}
            style={{ animationDuration: `${durationMs}ms` }}
          />
        </div>
      ) : null}
    </section>
  )
}
