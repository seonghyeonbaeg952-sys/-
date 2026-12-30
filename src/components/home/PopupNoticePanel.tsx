import type { Ref } from 'react'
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
  closeButtonRef?: Ref<HTMLButtonElement>
  stagedImage?: string
  onClose?: () => void
  onDismissToday?: () => void
}

/** Admin previews use the identical layout, without links, storage writes or a second dialog. */
export function PopupNoticePanel({ popup, stagedImage, closeButtonRef, onClose, onDismissToday }: PopupNoticePanelProps) {
  const { copy: copyText } = useSiteEditor()
  const href = getPopupLink(popup.button_href)
  const preview = !onClose
  const image = preview && stagedImage?.startsWith('blob:') && stagedImage === popup.image_url
    ? stagedImage : getNoticeImageUrl(popup.image_url)
  return (
    <div className="popup-notice">
      <div className="popup-notice__bar">
        <p>{copyText("home", "home.fixed.HomePopupManager.dfb14fbb9e", "NOTICE")}</p>
        <button
          aria-label={copyText("home", "home.fixed.HomePopupManager.5eb0f35253", "팝업 닫기")}
          className="popup-notice__close"
          disabled={preview}
          onClick={onClose}
          ref={closeButtonRef}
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
          sizes="(min-width: 768px) 512px, calc(100vw - 40px)"
          src={image}
          transform={{ quality: 78, resize: 'contain', width: 960, widths: [480, 720, 960, 1280] }}
        >
          {!preview && popup.button_label && href && (
            href.startsWith('/') || href.startsWith('#')
              ? <TransitionLink className="popup-notice__image-link" onClick={onClose} to={href}><span className="sr-only">{popup.button_label}</span></TransitionLink>
              : <a className="popup-notice__image-link" onClick={onClose} href={href}><span className="sr-only">{popup.button_label}</span></a>
          )}
        </OptimizedImage>
      )}
      <div className="popup-notice__copy">
        <h2 id={preview ? undefined : 'home-popup-title'}>{popup.title}</h2>
        {popup.content && <p>{popup.content}</p>}
        {popup.button_label && href && (
          preview
            ? <Button disabled showArrow variant="gold">{popup.button_label}</Button>
            : <Button href={href} onClick={onClose} variant="gold">{popup.button_label}</Button>
        )}
      </div>
      <div className="popup-notice__actions">
        <button disabled={preview} onClick={onDismissToday} type="button">
          {copyText("home", "home.fixed.HomePopupManager.2e4a51cc4d", "오늘 하루 보지 않기")}
        </button>
        <button disabled={preview} onClick={onClose} type="button">
          {copyText("home", "home.fixed.HomePopupManager.1e8c10206f", "닫기")}
        </button>
      </div>
    </div>
  )
}
