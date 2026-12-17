import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PublicPageLoadingContext } from '../layout/publicPageLoadingContext'
import { useHomeResponsiveViewport } from './useHomeResponsiveViewport'

const desktopIntroQuery =
  '(min-width: 1024px) and (prefers-reduced-motion: no-preference)'
const introScrollTolerance = 8
const introPrepareDeadline = 1200
const introHoldDeadline = 1900

export function HomeHeroIntroOverlay() {
  const pageLoading = useContext(PublicPageLoadingContext)
  const viewport = useHomeResponsiveViewport()
  const launchRef = useRef<HTMLDivElement>(null)
  const introPreparedAtRef = useRef<number | null>(null)
  const introPlayingAtRef = useRef<number | null>(null)
  const [shouldRenderIntro, setShouldRenderIntro] = useState(() =>
    typeof window === 'undefined' ? false : window.matchMedia(desktopIntroQuery).matches,
  )
  const [isAnimationReady, setIsAnimationReady] = useState(false)
  const [isDismissed, setIsDismissed] = useState(() =>
    typeof window !== 'undefined' && window.scrollY > introScrollTolerance,
  )
  const canShowIntro = !pageLoading && viewport === 'desktop' && shouldRenderIntro && !isDismissed

  useEffect(() => {
    const query = window.matchMedia(desktopIntroQuery)
    const handleChange = () => {
      setShouldRenderIntro(query.matches)
      if (!query.matches || viewport !== 'desktop') setIsDismissed(true)
    }

    handleChange()
    query.addEventListener('change', handleChange)

    return () => query.removeEventListener('change', handleChange)
  }, [viewport])

  useLayoutEffect(() => {
    const launch = launchRef.current
    if (!canShowIntro || !launch) return undefined

    const heroCopy = launch.closest('.home-intro-real-sample')
      ?.querySelector<HTMLElement>('.home-hero-copy')
    let fieldCompleted = false
    let copyCompleted = !isAnimationReady || !heroCopy
      || !window.getComputedStyle(heroCopy).animationName.split(',')
        .some(name => name.trim() === 'home-v4-hero-copy-intro-handoff')

    const budgetRef = isAnimationReady ? introPlayingAtRef : introPreparedAtRef
    const initialX = window.scrollX
    const initialY = window.scrollY
    const root = document.documentElement
    const previousOverflow = root.style.overflow
    const previousGutter = root.style.scrollbarGutter
    const currentGutter = isAnimationReady
      ? window.getComputedStyle(root).scrollbarGutter
      : previousGutter
    // Keep the existing layout width even when the browser hides its scrollbars.
    const heldGutter = currentGutter.includes('stable') || root.clientWidth === window.innerWidth
      ? currentGutter
      : 'stable'
    const startedAt = budgetRef.current ??= performance.now()
    if (isAnimationReady) {
      root.style.scrollbarGutter = heldGutter
      root.style.overflow = 'hidden'
    }
    let isHolding = isAnimationReady
    const releaseHold = () => {
      if (!isHolding) return
      isHolding = false
      if (root.style.overflow === 'hidden') root.style.overflow = previousOverflow
      if (root.style.scrollbarGutter === heldGutter) root.style.scrollbarGutter = previousGutter
    }
    const finish = () => {
      releaseHold()
      setIsDismissed(true)
    }
    const finishAnimation = (event: AnimationEvent) => {
      if (event.animationName === 'home-intro-field-release') fieldCompleted = true
      else if (event.animationName === 'home-v4-hero-copy-intro-handoff') copyCompleted = true
      else return
      // The copy selector depends on the overlay remaining mounted. Removing
      // it at field completion would cancel the last part of the hero fade.
      if (fieldCompleted && copyCompleted) finish()
    }
    const cancelAnimation = (event: AnimationEvent) => {
      if (event.animationName === 'home-intro-field-release'
        || event.animationName === 'home-v4-hero-copy-intro-handoff') finish()
    }
    const escapeIntro = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish()
    }
    const finishOnScroll = () => {
      if (window.scrollY !== initialY || window.scrollX !== initialX) finish()
    }

    // Hold only while the authored animation can play. Preparation stays
    // scrollable and has its own cap, so slow fonts cannot cut the sequence.
    // Complete from the visible field and hero fade, never a hidden sweep.
    // The watchdog allows CSS's first-frame/event-delivery lag; it does not
    // extend normal completion or truncate the authored 1450ms sequence.
    // Anchors may navigate normally; never reset coordinates or queue input.
    // StrictMode replay reuses each phase's first start, not a fresh budget.
    const deadline = window.setTimeout(
      finish,
      Math.max(0, (isAnimationReady ? introHoldDeadline : introPrepareDeadline) - (performance.now() - startedAt)),
    )
    launch.addEventListener('animationend', finishAnimation)
    launch.addEventListener('animationcancel', cancelAnimation)
    heroCopy?.addEventListener('animationend', finishAnimation)
    heroCopy?.addEventListener('animationcancel', cancelAnimation)
    window.addEventListener('keydown', escapeIntro)
    window.addEventListener('scroll', finishOnScroll, { passive: true })

    return () => {
      window.clearTimeout(deadline)
      launch.removeEventListener('animationend', finishAnimation)
      launch.removeEventListener('animationcancel', cancelAnimation)
      heroCopy?.removeEventListener('animationend', finishAnimation)
      heroCopy?.removeEventListener('animationcancel', cancelAnimation)
      window.removeEventListener('keydown', escapeIntro)
      window.removeEventListener('scroll', finishOnScroll)
      releaseHold()
    }
  }, [canShowIntro, isAnimationReady])

  useLayoutEffect(() => {
    const launchElement = launchRef.current
    const sampleRoot = launchElement?.closest('.home-intro-real-sample')
    const wordmarkElement = launchElement?.querySelector<HTMLElement>(
      '.home-intro-launch__wordmark',
    )
    const seedLetters = Array.from(
      launchElement?.querySelectorAll<HTMLElement>('.home-intro-launch__seed-letter') ?? [],
    )
    const launchWords = Array.from(
      launchElement?.querySelectorAll<HTMLElement>('.home-intro-launch__word') ?? [],
    )
    const titleElement = sampleRoot?.querySelector<HTMLElement>(
      '.home-hero-copy .home-hero-title-en',
    )

    if (
      !canShowIntro ||
      !launchElement ||
      !sampleRoot ||
      !wordmarkElement ||
      !titleElement
    ) {
      return undefined
    }

    let animationFrameId = 0
    let fontTimeoutId = 0
    let isCancelled = false
    const heroCopyElement = titleElement.closest<HTMLElement>('.home-hero-copy')

    const applyTitleMetrics = () => {
      const rootRect = sampleRoot.getBoundingClientRect()
      const titleRect = titleElement.getBoundingClientRect()
      const titleStyles = window.getComputedStyle(titleElement)
      const homeShell = sampleRoot.closest<HTMLElement>('.public-shell-home')
      const homeDensity =
        Number.parseFloat(
          homeShell
            ? window
                .getComputedStyle(homeShell)
                .getPropertyValue('--public-home-density')
            : '1',
        ) || 1
      const revealElement = titleElement.closest<HTMLElement>('.reveal-motion')
      const revealStyles = revealElement ? window.getComputedStyle(revealElement) : null
      const revealTransform = revealStyles?.transform ?? 'none'
      const revealMatrix =
        revealTransform && revealTransform !== 'none'
          ? new DOMMatrixReadOnly(revealTransform)
          : null
      const revealTranslateParts =
        revealStyles?.translate && revealStyles.translate !== 'none'
          ? revealStyles.translate.split(' ')
          : []
      const revealScaleParts =
        revealStyles?.scale && revealStyles.scale !== 'none'
          ? revealStyles.scale.split(' ')
          : []
      const revealTranslateX =
        (revealMatrix?.m41 ?? 0) +
        (Number.parseFloat(revealTranslateParts[0] ?? '0') || 0)
      const revealTranslateY =
        (revealMatrix?.m42 ?? 0) +
        (Number.parseFloat(revealTranslateParts[1] ?? '0') || 0)
      const revealScaleX =
        Math.abs(
          (revealMatrix?.a ?? 1) *
            (Number.parseFloat(revealScaleParts[0] ?? '1') || 1),
        ) || 1
      const titleFontSize = Number.parseFloat(titleStyles.fontSize)
      const titleLineHeight = Number.parseFloat(titleStyles.lineHeight)
      const scaledTitleFontSize = titleFontSize * homeDensity
      const scaledTitleLineHeight = titleLineHeight * homeDensity
      const scaledLetterSpacing = Number.parseFloat(titleStyles.letterSpacing) * homeDensity
      const setMetric = (name: string, value: string) => {
        launchElement.style.setProperty(name, value)
        wordmarkElement.style.setProperty(name, value)
      }

      /* The hero container uses CSS zoom at desktop density breakpoints.
       * Computed translate values are pre-zoom while getBoundingClientRect()
       * is post-zoom, so normalize the reveal offset before subtraction. */
      const titleLeft =
        titleRect.left - rootRect.left - revealTranslateX * homeDensity
      const titleTop =
        titleRect.top - rootRect.top - revealTranslateY * homeDensity

      setMetric('--intro-title-left', `${titleLeft}px`)
      setMetric('--intro-title-top', `${titleTop}px`)
      setMetric('--intro-title-width', `${titleRect.width / revealScaleX}px`)
      setMetric(
        '--intro-title-letter-spacing',
        Number.isFinite(scaledLetterSpacing) ? `${scaledLetterSpacing}px` : 'normal',
      )
      setMetric(
        '--intro-title-font-size',
        Number.isFinite(scaledTitleFontSize)
          ? `${scaledTitleFontSize}px`
          : titleStyles.fontSize,
      )
      setMetric(
        '--intro-title-line-height',
        Number.isFinite(scaledTitleLineHeight)
          ? `${scaledTitleLineHeight}px`
          : titleStyles.lineHeight,
      )

      const lineHeight =
        (Number.isFinite(scaledTitleLineHeight) && scaledTitleLineHeight) ||
        titleRect.height / 4
      const startScale =
        Number.parseFloat(
          window.getComputedStyle(launchElement).getPropertyValue('--intro-start-scale'),
        ) || 0.8

      launchWords.forEach((word, index) => {
        const seedRect = seedLetters[index]?.getBoundingClientRect()

        if (!seedRect) {
          return
        }

        word.style.setProperty(
          '--intro-start-x',
          `${seedRect.left - rootRect.left - titleLeft}px`,
        )
        word.style.setProperty(
          '--intro-start-y',
          `${seedRect.top - rootRect.top - (titleTop + lineHeight * index)}px`,
        )
        word.style.setProperty('--intro-letter-width', `${seedRect.width / startScale}px`)
      })

      return {
        fontSize: scaledTitleFontSize,
        left: titleLeft,
        lineHeight: scaledTitleLineHeight,
        top: titleTop,
        width: titleRect.width / revealScaleX,
      }
    }

    const waitForStableTitleMetrics = () =>
      new Promise<void>((resolve) => {
        let frameCount = 0
        let stableFrameCount = 0
        let previousMetrics: ReturnType<typeof applyTitleMetrics> | null = null

        const measure = () => {
          if (isCancelled) {
            resolve()
            return
          }

          const currentMetrics = applyTitleMetrics()
          const isStable =
            previousMetrics !== null &&
            Object.keys(currentMetrics).every((key) => {
              const metricKey = key as keyof typeof currentMetrics

              return (
                Math.abs(currentMetrics[metricKey] - previousMetrics![metricKey]) < 0.25
              )
            })

          stableFrameCount = isStable ? stableFrameCount + 1 : 0
          previousMetrics = currentMetrics
          frameCount += 1

          if (stableFrameCount >= 2 || frameCount >= 24) {
            resolve()
            return
          }

          animationFrameId = window.requestAnimationFrame(measure)
        }

        animationFrameId = window.requestAnimationFrame(measure)
      })

    const prepareAnimation = async () => {
      setIsAnimationReady(false)

      const fontReady = Promise.all([
        document.fonts.load('600 128px "Cormorant Garamond"'),
        document.fonts.ready,
      ])
        .then(() => undefined)
        .catch(() => undefined)
      const fontTimeout = new Promise<void>((resolve) => {
        fontTimeoutId = window.setTimeout(resolve, 200)
      })

      await Promise.race([fontReady, fontTimeout])
      window.clearTimeout(fontTimeoutId)

      if (isCancelled) {
        return
      }

      await waitForStableTitleMetrics()

      if (isCancelled) {
        return
      }

      animationFrameId = window.requestAnimationFrame(() => {
        if (!isCancelled) {
          setIsAnimationReady(true)
        }
      })
    }

    void prepareAnimation()
    const metricsObserver = new ResizeObserver(() => {
      applyTitleMetrics()
    })
    metricsObserver.observe(titleElement)
    if (heroCopyElement) {
      metricsObserver.observe(heroCopyElement)
    }
    window.addEventListener('resize', applyTitleMetrics)

    return () => {
      isCancelled = true
      window.cancelAnimationFrame(animationFrameId)
      window.clearTimeout(fontTimeoutId)
      metricsObserver.disconnect()
      window.removeEventListener('resize', applyTitleMetrics)
    }
  }, [canShowIntro])

  if (!canShowIntro) {
    return null
  }

  return (
    <div
      aria-hidden="true"
      className={
        isAnimationReady
          ? 'home-intro-launch home-intro-launch--ready'
          : 'home-intro-launch'
      }
      ref={launchRef}
    >
      <div className="home-intro-launch__field" />
      <div className="home-intro-launch__wordmark">
        <span className="home-intro-launch__word home-intro-launch__word--s">
          <span className="home-intro-launch__initial">S</span>
          <span className="home-intro-launch__tail">EOUL</span>
        </span>
        <span className="home-intro-launch__word home-intro-launch__word--m">
          <span className="home-intro-launch__initial">M</span>
          <span className="home-intro-launch__tail">OTET</span>
        </span>
        <span className="home-intro-launch__word home-intro-launch__word--y">
          <span className="home-intro-launch__initial">Y</span>
          <span className="home-intro-launch__tail">OUTH</span>
        </span>
        <span className="home-intro-launch__word home-intro-launch__word--c">
          <span className="home-intro-launch__initial">C</span>
          <span className="home-intro-launch__tail">HOIR</span>
        </span>
      </div>
      <div className="home-intro-launch__seed">
        <span className="home-intro-launch__seed-letter">S</span>
        <span className="home-intro-launch__seed-letter">M</span>
        <span className="home-intro-launch__seed-letter">Y</span>
        <span className="home-intro-launch__seed-letter">C</span>
      </div>
      <div className="home-intro-launch__shutters">
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="home-intro-launch__sweep" />
    </div>
  )
}
