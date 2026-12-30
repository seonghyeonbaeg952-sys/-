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

/** Admin previews use the identical layout, without links, storage writes or a second dialog. */
export function PopupNoticePanel({ popup, stagedImage, onClose, onDismissToday }: PopupNoticePanelProps) {
  const { copy: copyText } = useSiteEditor()
  const dismissLabel = copyText("home", "home.fixed.HomePopupManager.2e4a51cc4d", "오늘 하루 보지 않기")
  const compactDismissLabel = dismissLabel === '오늘 하루 보지 않기' ? '오늘은 보지 않기'
    : dismissLabel === 'Don’t show again today' ? 'Hide today' : dismissLabel
  const href = getPopupLink(popup.button_href)
  const preview = !onClose
  const image = preview && stagedImage?.startsWith('blob:') && stagedImage === popup.image_url
    ? stagedImage : getNoticeImageUrl(popup.image_url)
  const poster = Boolean(image && href && popup.button_label && !popup.content?.trim())
  const recruitmentPoster = poster && image === '/images/popups/smyc-recruitment-2027.png'
  const action = popup.button_label && href && (
    preview
      ? <Button disabled showArrow variant="gold">{popup.button_label}</Button>
      : <Button href={href} onClick={onClose} variant="gold">{popup.button_label}</Button>
  )
  return (
    <div className={poster ? 'popup-notice popup-notice--poster' : 'popup-notice'} data-recruitment-poster={recruitmentPoster || undefined}>
      <div className="popup-notice__bar">
        {!poster && <p>{copyText("home", "home.fixed.HomePopupManager.dfb14fbb9e", "NOTICE")}</p>}
        {!preview && (
          <button className="popup-notice__move" type="button" aria-label="팝업 위치 이동"
            title="상단을 끌거나 방향키로 이동 · 누르면 반대편으로 이동">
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
      {image && (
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
          {!preview && popup.button_label && href && (
            href.startsWith('/') || href.startsWith('#')
              ? <TransitionLink className="popup-notice__image-link" draggable={false} onClick={onClose} to={href}><span className="sr-only">{popup.button_label}</span></TransitionLink>
              : <a className="popup-notice__image-link" draggable={false} onClick={onClose} href={href}><span className="sr-only">{popup.button_label}</span></a>
          )}
        </OptimizedImage>
      )}
      <div className={poster ? 'sr-only' : 'popup-notice__copy'}>
        <h2 id={preview ? undefined : 'home-popup-title'}>{popup.title}</h2>
        {popup.content && <p>{popup.content}</p>}
        {!poster && action}
      </div>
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
