import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { popupScheduleStatus } from '../../lib/popupNoticeDates'
import { getSeoulDateString } from '../../lib/publicData'
import type { PopupNotice } from '../../types/content'
import { PopupNoticePanel } from './PopupNoticePanel'

const focusableSelector = 'a[href], button:not([disabled])'

function getDismissedTodayKey(popupId: string, todayKey: string) {
  return `smyc-home-popup-dismissed:${popupId}:${todayKey}`
}

function isDismissedToday(popupId: string, todayKey: string) {
  if (typeof window === 'undefined') {
    return false
  }

  try {
    return window.localStorage.getItem(getDismissedTodayKey(popupId, todayKey)) === 'true'
  } catch {
    return false
  }
}

function dismissToday(popupId: string, todayKey: string) {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.localStorage.setItem(getDismissedTodayKey(popupId, todayKey), 'true')
  } catch {
    // localStorage가 차단된 환경에서는 현재 세션 닫기만 적용됩니다.
  }
}

export function HomePopupManager({ popups }: { popups: PopupNotice[] }) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const [todayKey, setTodayKey] = useState(() => getSeoulDateString())
  const [closedPopupIds, setClosedPopupIds] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    if (!popups.length) return
    const nextMidnight = Date.parse(`${todayKey}T00:00:00+09:00`) + 86_400_000
    const refreshDay = () => setTodayKey(getSeoulDateString())
    const timer = window.setTimeout(refreshDay, Math.max(0, nextMidnight - Date.now()) + 100)
    document.addEventListener('visibilitychange', refreshDay)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refreshDay)
    }
  }, [todayKey, popups.length])

  const activePopup = popups
    .filter(popup => popupScheduleStatus(popup, todayKey) === 'active')
    .sort((first, second) => first.display_order - second.display_order)
    .slice(0, 3)
    .find(popup => !closedPopupIds.has(popup.id) && !isDismissedToday(popup.id, todayKey))
  const hasActivePopup = Boolean(activePopup)

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || !hasActivePopup) return
    const previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.showModal()
    return () => {
      dialog.close()
      document.body.style.overflow = previousBodyOverflow
    }
  }, [hasActivePopup])

  useLayoutEffect(() => {
    if (dialogRef.current) dialogRef.current.scrollTop = 0
    closeButtonRef.current?.focus({ preventScroll: true })
  }, [activePopup?.id])

  if (!activePopup) return null

  const closePopup = () => {
    setClosedPopupIds(current => new Set(current).add(activePopup.id))
  }

  const closeForToday = () => {
    dismissToday(activePopup.id, todayKey)
    closePopup()
  }

  const handleDialogKeyDown = (event: ReactKeyboardEvent<HTMLDialogElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closePopup()
      return
    }

    if (event.key !== 'Tab' || !dialogRef.current) {
      return
    }

    const focusableElements = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(focusableSelector),
    ).filter(
      (element) =>
        element.getAttribute('aria-hidden') !== 'true' &&
        !element.closest('[inert]') &&
        element.getClientRects().length > 0,
    )

    if (focusableElements.length === 0) {
      event.preventDefault()
      dialogRef.current.focus()
      return
    }

    const firstElement = focusableElements[0]
    const lastElement = focusableElements[focusableElements.length - 1]

    if (event.shiftKey && document.activeElement === firstElement) {
      event.preventDefault()
      lastElement.focus()
    } else if (!event.shiftKey && document.activeElement === lastElement) {
      event.preventDefault()
      firstElement.focus()
    }
  }

  return (
    <dialog
      aria-labelledby="home-popup-title"
      aria-modal="true"
      className="popup-notice-dialog"
      onCancel={event => { event.preventDefault(); closePopup() }}
      onKeyDown={handleDialogKeyDown}
      ref={dialogRef}
    >
      <PopupNoticePanel
        key={activePopup.id}
        popup={activePopup}
        closeButtonRef={closeButtonRef}
        onClose={closePopup}
        onDismissToday={closeForToday}
      />
    </dialog>
  )
}
