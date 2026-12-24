import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import type { Notice } from '../../types/content'
import { TransitionLink } from '../common/TransitionLink'
import { workflowDate, workflowTextLanguage } from '../common/workflowCopy'
import { formatNoticeDate } from '../notices/noticeViewModel'
import './HomeNoticeLine.css'

export function HomeNoticeLine({ notices }: { notices: Notice[] }) {
  const { enabled, language, translate } = useSampleLanguage()
  // The home feed already applies pin expiry and sorts by importance, then date.
  const notice = notices.find(item => item.is_visible && item.title.trim())
  if (!notice) return null

  const english = enabled && language === 'en'
  return (
    <div className="home-notice-line">
      <div className="home-notice-line__inner">
        <TransitionLink className="home-notice-line__story" to={`/notices/${encodeURIComponent(notice.id)}`}>
          <span className="home-notice-line__label">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9h5l10-5v15L9 14H4a2 2 0 0 1-2-2v-1a2 2 0 0 1 2-2ZM9 9v5m-4 0 2 6h3l-2-6m14-4v3" />
            </svg>
            {translate(notice.is_important ? '중요 공지' : '공지사항')}
          </span>
          <strong lang={workflowTextLanguage(notice.title, english)}>{notice.title}</strong>
          <time dateTime={notice.created_at}>{workflowDate(notice.created_at, formatNoticeDate(notice.created_at), english)}</time>
        </TransitionLink>
        <TransitionLink className="home-notice-line__all" to="/notices" aria-label={translate('전체 공지 보기')}>
          {translate('전체 보기')} <span aria-hidden="true">→</span>
        </TransitionLink>
      </div>
    </div>
  )
}
