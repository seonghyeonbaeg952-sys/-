import type { Concert } from '../../types/content'
import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import { getConcertBooking } from '../concerts/concertScheduleModel'
import { useConcertBookingClock } from '../concerts/useConcertBookingClock'
import { Button } from '../common/Button'

export function ConcertBookingLink({ concert, className }: { concert: Concert; className?: string }) {
  const { enabled, language, translate } = useSampleLanguage()
  const now = useConcertBookingClock([concert])
  const booking = getConcertBooking(concert, now)
  if (booking?.status !== 'open' || concert.status === 'closed' || !concert.is_visible) return null

  return (
    <Button
      className={className}
      href={booking.url}
      target="_blank"
      rel="noopener noreferrer"
      variant="secondary"
      showArrow={false}
      aria-label={enabled && language === 'en' ? 'Book tickets (opens in a new tab)' : '예매하기 (새 창)'}
    >
      {translate('예매하기')} <span aria-hidden="true">→</span>
    </Button>
  )
}
