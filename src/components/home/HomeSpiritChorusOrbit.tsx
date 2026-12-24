import { useSiteEditor } from '../site-editor/useSiteEditor'
import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import { HomeCopy } from './HomeCopy'
import { SiteCopy } from '../site-editor/SiteCopy'
import { splitHomeCopyLines } from '../../lib/homeCopySlices'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'

import {
  getAboutSectionCopy,
  homeSpiritBookletPages,
} from '../../constants/spiritContent'
import { HOME_CONTENT_DEFAULTS_V2 } from '../../constants/homeContentV2'
import type { AboutSectionRow } from '../../types/cms'
import type { HomeContentV2 } from '../../types/homeContent'
import { Button } from '../common/Button'
import { Container } from '../common/Container'
import { HomeSectionStaffCue } from '../common/HomeSectionStaffCue'
import { ResponsiveSpiritList } from './ResponsiveSpiritList'
import { useHomeResponsiveViewport } from './useHomeResponsiveViewport'
import '../../styles/home-spirit-chorus-orbit.css'

type HomeSpiritChorusOrbitProps = {
  sections: AboutSectionRow[]
  wrapper: HomeContentV2['spiritWrapper']
}

type OrbitNodeStyle = CSSProperties & {
  '--orbit-node-delay': string
}

type OrbitHeadlineStyle = CSSProperties & {
  '--orbit-line-delay': string
}

const reducedMotionQuery = '(prefers-reduced-motion: reduce)'

const defaultFilm = HOME_CONTENT_DEFAULTS_V2.spiritWrapper

function prefersLargeFilm() {
  if (typeof window === 'undefined') return false
  const connection = (window.navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string }
  } | undefined)?.connection
  if (connection?.saveData || /^(slow-2g|2g|3g)$/.test(connection?.effectiveType ?? '')) return false

  // object-fit: cover scales the film to fill both axes, including high-DPI displays.
  const density = window.devicePixelRatio || 1
  return window.innerWidth * density > 1600 || window.innerHeight * density > 900
}

const movementLabels = [
  '이름',
  '합창교육',
  '교회음악',
  '공동체',
  '다음 세대',
] as const

function createPages(
  sections: AboutSectionRow[],
  defaultCtaLabel: string,
) {
  return homeSpiritBookletPages.map((page) =>
    getAboutSectionCopy(sections, `home_spirit_${page.id}`, {
      body: page.body,
      ctaLabel: page.ctaLabel || defaultCtaLabel,
      ctaUrl: page.ctaHref,
      eyebrow: page.eyebrow,
      subtitle: page.summary,
      title: page.title,
    }),
  )
}

function usePrefersReducedMotion() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window === 'undefined'
      ? false
      : window.matchMedia(reducedMotionQuery).matches,
  )

  useEffect(() => {
    const query = window.matchMedia(reducedMotionQuery)
    const update = () => setPrefersReducedMotion(query.matches)

    update()
    query.addEventListener('change', update)

    return () => query.removeEventListener('change', update)
  }, [])

  return prefersReducedMotion
}

function HomeSpiritChorusOrbitDesktop({
  sections,
  wrapper,
}: HomeSpiritChorusOrbitProps) {
  const { translate, enabled, language } = useSampleLanguage()
  const english = enabled && language === 'en'
  const { copy: copyText } = useSiteEditor()
  const sectionRef = useRef<HTMLElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  // Keep playback uninterrupted if the user resizes the window or changes zoom.
  const [largeDisplay] = useState(prefersLargeFilm)
  const useLargeFilm = largeDisplay && wrapper.backgroundVideoUrl === defaultFilm.backgroundVideoUrl
  const poster = useLargeFilm && wrapper.backgroundPosterUrl === defaultFilm.backgroundPosterUrl
    ? '/videos/spirit/spirit-cinematic-orbit-1440p.webp'
    : wrapper.backgroundPosterUrl
  const [playing, setPlaying] = useState(false)
  const [videoFailed, setVideoFailed] = useState(false)
  const [playIntent, setPlayIntent] = useState<boolean | null>(null)
  const playbackLabel = playing
    ? (english ? 'Pause video' : '공연 영상 일시정지')
    : (english ? 'Play video' : '공연 영상 재생')
  const hoverCloseTimerRef = useRef<number | null>(null)
  const pages = useMemo(
    () => createPages(sections, wrapper.ctaLabel),
    [sections, wrapper.ctaLabel],
  )
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null)
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  const prefersReducedMotion = usePrefersReducedMotion()
  const [hasEntered, setHasEntered] = useState(() =>
    typeof window === 'undefined'
      ? true
      : window.matchMedia(reducedMotionQuery).matches,
  )

  useEffect(() => {
    if (hasEntered) {
      return
    }

    const section = sectionRef.current
    const motionPreference = window.matchMedia(reducedMotionQuery)

    if (!section || motionPreference.matches || !('IntersectionObserver' in window)) {
      setHasEntered(true)
      return
    }

    // Let the audience see the performance before the words enter. A tall
    // translated section may fill the viewport before half of it can fit.
    const revealAt = Math.min(0.5, window.innerHeight * 0.5 / Math.max(1, section.offsetHeight))
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= revealAt)) {
          setHasEntered(true)
          observer.disconnect()
        }
      },
      {
        threshold: revealAt,
      },
    )

    const revealWithoutMotion = () => {
      if (motionPreference.matches) {
        setHasEntered(true)
        observer.disconnect()
      }
    }

    observer.observe(section)
    motionPreference.addEventListener('change', revealWithoutMotion)

    return () => {
      observer.disconnect()
      motionPreference.removeEventListener('change', revealWithoutMotion)
    }
  }, [hasEntered])

  useEffect(
    () => () => {
      if (hoverCloseTimerRef.current !== null) {
        window.clearTimeout(hoverCloseTimerRef.current)
      }
    },
    [],
  )

  useEffect(() => {
    const video = videoRef.current

    if (!video) {
      return
    }

    if (!hasEntered || !(playIntent ?? !prefersReducedMotion)) {
      video.pause()
      return
    }

    const start = () => {
      void video.play().catch(() => {
        // Autoplay can be blocked. Keep the poster and the manual play action.
        if (video.paused) setPlaying(false)
      })
    }
    if (!('IntersectionObserver' in window)) {
      start()
      return () => video.pause()
    }

    const visibility = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) start()
      else video.pause()
    })
    visibility.observe(video)
    return () => {
      visibility.disconnect()
      video.pause()
    }
  }, [hasEntered, playIntent, prefersReducedMotion, wrapper.backgroundVideoUrl])

  const activeIndex = focusedIndex ?? hoveredIndex
  const activePage = activeIndex === null ? null : pages[activeIndex]
  const activeNumber = String((activeIndex ?? 0) + 1).padStart(2, '0')
  const orbitHeadlineLines = wrapper.orbitHeadline
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const orbitHeadlineSlices = splitHomeCopyLines(wrapper.orbitHeadline)

  const cancelHoverClose = () => {
    if (hoverCloseTimerRef.current === null) {
      return
    }

    window.clearTimeout(hoverCloseTimerRef.current)
    hoverCloseTimerRef.current = null
  }

  const showHoveredPage = (index: number) => {
    cancelHoverClose()
    setHoveredIndex(index)
  }

  const queueHoverClose = () => {
    cancelHoverClose()
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setHoveredIndex(null)
      hoverCloseTimerRef.current = null
    }, 160)
  }

  return (
    <section
      aria-labelledby="home-spirit-chorus-orbit-heading"
      className="flow-section home-section home-spirit-chorus-orbit"
      data-flow-section="spirit"
      data-orbit-motion={hasEntered ? 'entered' : 'idle'}
      id="home-spirit-chorus-orbit"
      onFocusCapture={() => setHasEntered(true)}
      ref={sectionRef}
    >
      <div aria-hidden="true" className="home-spirit-chorus-orbit__media">
        <video
          className="home-spirit-chorus-orbit__video"
          disablePictureInPicture
          loop
          muted
          onPlaying={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onLoadedData={() => setVideoFailed(false)}
          playsInline
          poster={poster}
          preload="metadata"
          ref={videoRef}
          tabIndex={-1}
        >
          {useLargeFilm && <source src="/videos/spirit/spirit-cinematic-orbit-1440p.mp4" type="video/mp4" />}
          <source src={wrapper.backgroundVideoUrl} type="video/mp4" onError={() => setVideoFailed(true)} />
        </video>
        <span className="home-spirit-chorus-orbit__video-scrim" />
      </div>

      <HomeSectionStaffCue
        className="home-section-staff-cue--spirit"
        label={copyText("home", "home.fixed.HomeSpiritChorusOrbit.2c3d6b050d", "정신")}
        noteOffset={21}
        symbol="♫"
      />

      <Container className="home-spirit-chorus-orbit__container">
        <div className="home-spirit-chorus-orbit__datum">
          <span>{copyText("home", "home.fixed.HomeSpiritChorusOrbit.efc3b66373", "SEOUL MOTET YOUTH CHOIR")}</span>
        </div>

        {!videoFailed && wrapper.backgroundVideoUrl && (
          <button
            type="button"
            className="home-spirit-chorus-orbit__playback"
            aria-label={playbackLabel}
            title={playbackLabel}
            onClick={() => {
              if (playing) {
                setPlayIntent(false)
              } else {
                setPlayIntent(true)
                void videoRef.current?.play().catch(() => setPlaying(false))
              }
            }}
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="currentColor">
              <path d={playing ? 'M4 3h4v14H4z M12 3h4v14h-4z' : 'M5 3l12 7-12 7z'} />
            </svg>
          </button>
        )}
        <div className="home-spirit-chorus-orbit__stage">
          <div
            aria-hidden="true"
            className="home-spirit-chorus-orbit__geometry"
          >
            <span className="home-spirit-chorus-orbit__breath" />
            <span className="home-spirit-chorus-orbit__ring home-spirit-chorus-orbit__ring--outer" />
            <span className="home-spirit-chorus-orbit__ring home-spirit-chorus-orbit__ring--inner" />
            <span className="home-spirit-chorus-orbit__voice-path">
              <span className="home-spirit-chorus-orbit__voice-dot" />
            </span>
          </div>

          <div
            className="home-spirit-chorus-orbit__center"
            data-detail-open={activePage ? 'true' : 'false'}
          >
            <span
              aria-hidden="true"
              className="home-spirit-chorus-orbit__watermark"
            >{copyText("home", "home.fixed.HomeSpiritChorusOrbit.10cab5911a", "SPIRIT")}</span>
            <div
              aria-hidden={activePage ? 'true' : undefined}
              className="home-spirit-chorus-orbit__center-default"
            >
              <p className="home-spirit-chorus-orbit__eyebrow">
                <HomeCopy sourceKey="home.spiritWrapper.orbitEyebrow" text={wrapper.orbitEyebrow} />
              </p>
              <h2
                className="home-spirit-chorus-orbit__headline"
                id="home-spirit-chorus-orbit-heading"
              >
                {orbitHeadlineLines.map((line, index) => (
                  <span
                    key={line}
                    style={{ '--orbit-line-delay': `${940 + index * 140}ms` } as OrbitHeadlineStyle}
                  >
                    <HomeCopy sourceKey="home.spiritWrapper.orbitHeadline" text={line} fullText={wrapper.orbitHeadline} offset={orbitHeadlineSlices[index].offset} />
                  </span>
                ))}
              </h2>
              <p className="home-spirit-chorus-orbit__signature">
                <HomeCopy sourceKey="home.spiritWrapper.orbitSignature" text={wrapper.orbitSignature} />
              </p>
            </div>

            <div
              aria-atomic="true"
              aria-hidden={activePage ? undefined : 'true'}
              aria-live="polite"
              className="home-spirit-chorus-orbit__detail"
              id="home-spirit-chorus-orbit-detail"
              role="status"
            >
              {activePage ? (
                <>
                  <p className="home-spirit-chorus-orbit__detail-eyebrow">
                    {activeNumber} · {activePage.eyebrow}
                  </p>
                  <h3 className="home-spirit-chorus-orbit__detail-title">
                    <SiteCopy page="home" id={`home.content.spirit.${homeSpiritBookletPages[activeIndex ?? 0].id}.title`} fallback={activePage.title} />
                  </h3>
                  <p className="home-spirit-chorus-orbit__detail-body">
                    <SiteCopy page="home" id={`home.content.spirit.${homeSpiritBookletPages[activeIndex ?? 0].id}.body`} fallback={activePage.body} />
                  </p>
                </>
              ) : null}
            </div>
          </div>

          <ol
            aria-label={copyText("home", "home.fixed.HomeSpiritChorusOrbit.b1ffe43d35", "서울모테트청소년합창단의 다섯 가지 정신")}
            className="home-spirit-chorus-orbit__values"
          >
            {pages.map((page, index) => (
              <li
                className="home-spirit-chorus-orbit__value"
                data-active={activeIndex === index ? 'true' : 'false'}
                data-orbit-node={index + 1}
                key={homeSpiritBookletPages[index].id}
                style={
                  {
                    '--orbit-node-delay': `${1680 + index * 480}ms`,
                  } as OrbitNodeStyle
                }
              >
                <button
                  aria-controls="home-spirit-chorus-orbit-detail"
                  aria-expanded={activeIndex === index}
                  aria-label={`${translate(movementLabels[index])}: ${copyText('home', `home.content.spirit.${homeSpiritBookletPages[index].id}.title`, page.title)}`}
                  className="home-spirit-chorus-orbit__value-trigger"
                  onBlur={() => setFocusedIndex(null)}
                  onFocus={() => setFocusedIndex(index)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      event.preventDefault()
                      setFocusedIndex(null)
                      setHoveredIndex(null)
                      event.currentTarget.blur()
                    }
                  }}
                  onPointerEnter={() => showHoveredPage(index)}
                  onPointerLeave={queueHoverClose}
                  title={copyText('home', `home.content.spirit.${homeSpiritBookletPages[index].id}.title`, page.title)}
                  type="button"
                >
                  <span className="home-spirit-chorus-orbit__value-motion">
                    <span
                      aria-hidden="true"
                      className="home-spirit-chorus-orbit__value-halo"
                    />
                    <span
                      aria-hidden="true"
                      className="home-spirit-chorus-orbit__value-dot"
                    />
                    <span className="home-spirit-chorus-orbit__value-copy">
                      <b>{String(index + 1).padStart(2, '0')}</b>
                      <span>{translate(movementLabels[index])}</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>

        <div className="home-spirit-chorus-orbit__action">
          <Button
            className="home-spirit-chorus-orbit__cta"
            href="/spirit"
            size="sm"
            variant="secondary"
          >
            <HomeCopy sourceKey="home.spiritWrapper.ctaLabel" text={wrapper.ctaLabel} />
          </Button>
        </div>
      </Container>
    </section>
  )
}

export function HomeSpiritChorusOrbit(props: HomeSpiritChorusOrbitProps) {
  const isDesktop = useHomeResponsiveViewport() === 'desktop'

  if (!isDesktop) {
    return <ResponsiveSpiritList wrapper={props.wrapper} />
  }

  return <HomeSpiritChorusOrbitDesktop key={props.wrapper.backgroundVideoUrl} {...props} />
}
