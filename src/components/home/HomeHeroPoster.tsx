import { useState } from 'react'
import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import { getPopupLink } from '../../lib/popupNoticeLink'
import type { HeroSlide } from '../../types/content'
import { TransitionLink } from '../common/TransitionLink'
import './HomeHeroPoster.css'

type Props = {
  slide: HeroSlide
  alt: string
  interactive: boolean
  priority: boolean
  onError: () => void
  onFocus: () => void
}

const recruitmentArt = '/images/hero/smyc-recruitment-2027-duet'

// Extend a flat poster's paper colour into the unused space without stretching
// the artwork. Third-party images without CORS keep the neutral background.
function matchPaper(image: HTMLImageElement) {
  const panel = image.closest<HTMLElement>('.home-hero-poster')
  if (!panel) return
  panel.style.removeProperty('background-color')
  delete panel.dataset.dark
  try {
    const sample = document.createElement('canvas')
    sample.width = sample.height = 1
    const context = sample.getContext('2d')
    if (!context) return
    context.drawImage(image, 0, 0, 1, 1, 0, 0, 1, 1)
    const [r, g, b, alpha] = context.getImageData(0, 0, 1, 1).data
    if (alpha === 255) {
      panel.style.backgroundColor = `rgb(${r} ${g} ${b})`
      if (r * .299 + g * .587 + b * .114 < 136) panel.dataset.dark = 'true'
    }
  } catch {
    // The image remains visible when the browser blocks pixel reads.
  }
}

export function HomeHeroPoster({ slide, alt, interactive, priority, onError, onFocus }: Props) {
  const { language } = useSampleLanguage()
  const [failedMobile, setFailedMobile] = useState('')
  // Only localise the bundled artwork. A CMS replacement already carries its own language.
  const english = language === 'en' && slide.image_url === `${recruitmentArt}.png`
  const desktop = english ? `${recruitmentArt}-en.svg` : slide.image_url
  const portrait = slide.mobile_image_url?.trim()
  const mobile = english && (!portrait || portrait === `${recruitmentArt}-mobile.png`)
    ? `${recruitmentArt}-en-mobile.svg` : portrait
  const href = getPopupLink(slide.poster_href)
  const picture = (
    <picture>
      {mobile && mobile !== failedMobile && <source media="(orientation: portrait)" srcSet={mobile} />}
      <img
        src={desktop}
        alt={alt}
        crossOrigin={/^https:\/\/[a-z0-9-]+\.supabase\.co\//i.test(desktop) ? 'anonymous' : undefined}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        onLoad={event => matchPaper(event.currentTarget)}
        onError={event => {
          if (mobile && mobile !== failedMobile && event.currentTarget.currentSrc === new URL(mobile, document.baseURI).href) {
            setFailedMobile(mobile)
          } else {
            onError()
          }
        }}
      />
    </picture>
  )
  const linkProps = { tabIndex: interactive ? 0 : -1, onFocus }
  return (
    <div className="home-hero-poster">
      {!href ? picture : href.startsWith('/') || href.startsWith('#')
        ? <TransitionLink to={href} {...linkProps}>{picture}</TransitionLink>
        : <a href={href} {...linkProps}>{picture}</a>}
    </div>
  )
}
