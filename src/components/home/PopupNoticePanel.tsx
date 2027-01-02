import type { ReactNode } from 'react'
import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import { getNoticeImageUrl } from '../../lib/noticeResources'
import { getPopupLink } from '../../lib/popupNoticeLink'
import type { PopupNotice } from '../../types/content'
import { Button } from '../common/Button'
import { OptimizedImage } from '../common/OptimizedImage'
import { TransitionLink } from '../common/TransitionLink'
import { useSiteEditor } from '../site-editor/useSiteEditor'
import './PopupNoticePanel.css'

type PopupNoticePanelProps = {
  popup: Pick<PopupNotice, 'title' | 'content' | 'image_url' | 'image_alt' | 'button_label' | 'button_href'>
  stagedImage?: string
  onClose?: () => void
  onDismissToday?: () => void
}

/** The 2027 print artwork is in Korean. Keep its English edition selectable and readable at phone sizes. */
function EnglishAuditions({ title, link }: { title: string; link: ReactNode }) {
  return (
    <article className="popup-auditions" lang="en">
      <header>
        <p>Seoul Motet Youth Choir</p>
        <h2 id="home-popup-title">{title}</h2>
        <p>Apply year-round · Saturdays at 1 pm</p>
        {link}
      </header>
      <div className="popup-auditions__programme">
        <p>Founded in 2014, Seoul Motet Youth Choir brings young singers together through choral training, concerts and international exchange.</p>
        <dl>
          <dt>Eligibility</dt>
          <dd>Students in grades 4–12 and university students aged 22 or younger.</dd>
          <dt>Rehearsals</dt>
          <dd>Saturdays, 10 am–1 pm</dd>
          <dt>Location</dt>
          <dd>Seoul Motet Music Foundation, a five-minute walk from Nambu Bus Terminal Station.</dd>
        </dl>
        <h3>European tour · July 10–20, 2027</h3>
        <p>Planned stops include Paris and Provence in France, Milan in Italy and Geneva in Switzerland.</p>
      </div>
    </article>
  )
}

/** Admin previews show the supplied artwork without links, storage writes or a second dialog. */
export function PopupNoticePanel({ popup, stagedImage, onClose, onDismissToday }: PopupNoticePanelProps) {
  const { copy: copyText } = useSiteEditor()
  const { language } = useSampleLanguage()
  const dismissLabel = copyText("home", "home.fixed.HomePopupManager.2e4a51cc4d", "오늘 하루 보지 않기")
  const compactDismissLabel = dismissLabel === '오늘 하루 보지 않기' ? '오늘은 보지 않기'
    : dismissLabel === 'Don’t show again today' ? 'Hide today' : dismissLabel
  const href = getPopupLink(popup.button_href)
  const preview = !onClose
  const image = preview && stagedImage?.startsWith('blob:') && stagedImage === popup.image_url
    ? stagedImage : getNoticeImageUrl(popup.image_url)
  const poster = Boolean(image && href && popup.button_label && !popup.content?.trim())
  const recruitmentPoster = poster && image === '/images/popups/smyc-recruitment-2027.png'
  const englishPoster = recruitmentPoster && language === 'en' && !preview
  const buttonLabel = englishPoster && /[가-힣]/.test(popup.button_label ?? '') ? 'Apply now' : popup.button_label
  const posterLink = !preview && buttonLabel && href && (
    href.startsWith('/') || href.startsWith('#')
      ? <TransitionLink className="popup-notice__image-link" draggable={false} onClick={onClose} to={href}><span className="sr-only">{buttonLabel}</span></TransitionLink>
      : <a className="popup-notice__image-link" draggable={false} onClick={onClose} href={href}><span className="sr-only">{buttonLabel}</span></a>
  )
  const action = popup.button_label && href && (
    preview
      ? <Button disabled showArrow variant="gold">{popup.button_label}</Button>
      : <Button href={href} onClick={onClose} variant="gold">{buttonLabel}</Button>
  )
  return (
    <div className={poster ? 'popup-notice popup-notice--poster' : 'popup-notice'} data-recruitment-poster={recruitmentPoster || undefined}>
      <div className="popup-notice__bar">
        {!poster && <p>{copyText("home", "home.fixed.HomePopupManager.dfb14fbb9e", "NOTICE")}</p>}
        {!preview && (
          <button className="popup-notice__move" type="button" aria-label={language === 'en' ? 'Move popup' : '팝업 위치 이동'}
            title={language === 'en' ? 'Drag or use the arrow keys to move. Click to switch sides.' : '상단을 끌거나 방향키로 이동 · 누르면 반대편으로 이동'}>
            <span aria-hidden="true" />
          </button>
        )}
        <button
          aria-label={copyText("home", "home.fixed.HomePopupManager.5eb0f35253", "팝업 닫기")}
          className="popup-notice__close"
          disabled={preview}
          onClick={onClose}
          type="button"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {englishPoster ? (
        <EnglishAuditions title={popup.title && !/[가-힣]/.test(popup.title) ? popup.title : '2027 Auditions'} link={posterLink} />
      ) : image && (
        <OptimizedImage
          alt={popup.image_alt || popup.title}
          className="popup-notice__image"
          fallbackVariant="poster"
          loading="eager"
          objectFit="contain"
          priority
          sizes={poster ? '(min-width: 768px) min(36vw, 440px), min(64vw, 300px)' : '(min-width: 768px) 352px, calc(100vw - 24px)'}
          src={image}
          transform={{ quality: 78, resize: 'contain', width: 960, widths: [480, 720, 960, 1280] }}
        >
          {posterLink}
        </OptimizedImage>
      )}
      {!englishPoster && <div className={poster ? 'sr-only' : 'popup-notice__copy'}>
        <h2 id={preview ? undefined : 'home-popup-title'}>{popup.title}</h2>
        {popup.content && <p>{popup.content}</p>}
        {!poster && action}
      </div>}
      <div className="popup-notice__actions">
        <button className="popup-notice__dismiss" disabled={preview} onClick={onDismissToday} type="button">
          <span className="popup-label-full">{dismissLabel}</span>
          {poster && <span className="popup-label-short">{compactDismissLabel}</span>}
        </button>
        {poster ? action : <button disabled={preview} onClick={onClose} type="button">
          {copyText("home", "home.fixed.HomePopupManager.1e8c10206f", "닫기")}
        </button>}
      </div>
    </div>
  )
}
