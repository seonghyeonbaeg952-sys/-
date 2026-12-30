import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { popupScheduleStatus } from '../../lib/popupNoticeDates'
import { getSeoulDateString } from '../../lib/publicData'
import type { PopupNotice } from '../../types/content'
import { PopupNoticePanel } from './PopupNoticePanel'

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
  const [expandedId, setExpandedId] = useState<string | null>(null)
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
  const id = activePopup?.id
  useEffect(() => {
    if (!id) return
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog:modal')) return
      if (id) setClosedPopupIds(current => new Set(current).add(id))
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [id])

  if (!activePopup || typeof document === 'undefined') return null
  const closePopup = () => setClosedPopupIds(current => new Set(current).add(activePopup.id))
  return createPortal(
    <dialog open key={activePopup.id} aria-labelledby="home-popup-title" className="popup-notice-dialog">
      <PopupNoticePanel
        popup={activePopup}
        expanded={expandedId === activePopup.id}
        onToggle={() => setExpandedId(current => current === activePopup.id ? null : activePopup.id)}
        onClose={closePopup}
        onDismissToday={() => {
          dismissToday(activePopup.id, todayKey)
          closePopup()
        }}
      />
    </dialog>,
    document.body,
  )
}
