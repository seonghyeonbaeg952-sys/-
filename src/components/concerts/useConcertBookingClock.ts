import { useEffect, useState } from 'react'

import { getConcertBooking, type ConcertBookingOptions } from './concertScheduleModel'

const MAX_BROWSER_TIMEOUT = 2_147_483_647

export function useConcertBookingClock(concerts: readonly ConcertBookingOptions[]) {
  const [now, setNow] = useState(Date.now)
  let nextOpening = Infinity
  for (const concert of concerts) {
    const booking = getConcertBooking(concert, now)
    if (booking?.status === 'scheduled') nextOpening = Math.min(nextOpening, booking.opensAt)
  }

  useEffect(() => {
    if (!Number.isFinite(nextOpening)) return

    // Browsers cap timer delays and can postpone timers in background tabs.
    const delay = Math.min(MAX_BROWSER_TIMEOUT, Math.max(1, nextOpening - Date.now()))
    const timer = window.setTimeout(() => setNow(Date.now()), delay)
    return () => window.clearTimeout(timer)
  }, [nextOpening, now])

  useEffect(() => {
    function syncClock() {
      if (document.visibilityState === 'visible') setNow(Date.now())
    }

    document.addEventListener('visibilitychange', syncClock)
    window.addEventListener('focus', syncClock)
    return () => {
      document.removeEventListener('visibilitychange', syncClock)
      window.removeEventListener('focus', syncClock)
    }
  }, [])

  return now
}
