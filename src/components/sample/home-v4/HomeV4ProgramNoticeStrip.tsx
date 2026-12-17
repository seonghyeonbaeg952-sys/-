import { FormattedCopy } from '../../site-editor/FormattedCopy'
import { useSiteEditor } from '../../site-editor/useSiteEditor'
import { HomeCopy } from '../../home/HomeCopy'
import { useHomeNoticeTitle } from '../../home/useHomeNoticeTitle'
import type { Notice } from '../../../types/content'
import { getColorSampleHref } from '../../../utils/colorSamplePath'
import { formatShortDate } from '../../../utils/formatDate'
import { TransitionLink } from '../../common/TransitionLink'

type HomeV4ProgramNoticeStripProps = {
  emptyDescription?: string
  emptyButtonLabel?: string
  emptyTitle?: string
  notices: Notice[]
  panelButtonLabel?: string
  panelTitle?: string
}

const categoryLabels: Record<Notice['category'], string> = {
  concert: '공연 소식',
  join: '모집 안내',
  news: '합창단 소식',
  notice: '일반 안내',
  press: '보도자료',
  rehearsal: '연습 안내',
}

export function HomeV4ProgramNoticeStrip({
  emptyDescription = '새로운 공지와 합창단 소식을 준비하고 있습니다.',
  emptyButtonLabel = '공지사항 보기',
  emptyTitle = '등록된 공지사항이 없습니다',
  notices,
  panelButtonLabel = '전체 보기',
  panelTitle,
}: HomeV4ProgramNoticeStripProps) {
  const { copy: copyText } = useSiteEditor()
  const heading = useHomeNoticeTitle(panelTitle)
  const accessibleTitle = useHomeNoticeTitle(copyText("home", "home.fixed.HomeV4ProgramNoticeStrip.0fc2f8b46a", "공지사항"))
  const visibleNotices = notices.filter(notice => notice.is_visible).slice(0, 3)

  return (
    <aside
      aria-label={accessibleTitle}
      className="home-v4-program-note"
      data-empty={visibleNotices.length === 0 ? 'true' : undefined}
    >
      <div className="home-v4-program-note__heading">
        <p>{copyText("home", "home.fixed.HomeV4ProgramNoticeStrip.dfb14fbb9e", "NOTICE")}</p>
        <h3><HomeCopy sourceKey="home.concertProgram.noticePanelTitle" text={heading} /></h3>
      </div>

      <TransitionLink
        className="home-v4-program-note__all"
        to={getColorSampleHref('/notices')}
      >
        <span><HomeCopy sourceKey="home.concertProgram.noticePanelCtaLabel" text={panelButtonLabel} /></span>
        <span aria-hidden="true">→</span>
      </TransitionLink>

      {visibleNotices.length > 0 ? (
        <div className="home-v4-program-note__items">
          {visibleNotices.map(notice => (
            <TransitionLink
              className="home-v4-program-note__item"
              key={notice.id}
              to={getColorSampleHref(`/notices/${notice.id}`)}
            >
              <span className="home-v4-program-note__meta">
                <span className="home-v4-program-note__category">
                  {notice.is_important
                    ? <FormattedCopy page="home" id="home.fixed.HomeV4ProgramNoticeStrip.f1d13e27f7" text={copyText("home", "home.fixed.HomeV4ProgramNoticeStrip.f1d13e27f7", "중요 안내")}>{copyText("home", "home.fixed.HomeV4ProgramNoticeStrip.f1d13e27f7", "중요 안내")}</FormattedCopy>
                    : <FormattedCopy page="home" id={`home.noticeStripCategory.${notice.category}`} text={copyText('home', `home.noticeStripCategory.${notice.category}`, categoryLabels[notice.category])}>{copyText('home', `home.noticeStripCategory.${notice.category}`, categoryLabels[notice.category])}</FormattedCopy>}
                </span>
                <time dateTime={notice.created_at}>
                  {formatShortDate(notice.created_at)}
                </time>
              </span>
              <strong>{notice.title}</strong>
            </TransitionLink>
          ))}
        </div>
      ) : (
        <div className="home-v4-program-note__empty">
          <strong><HomeCopy sourceKey="home.concertProgram.emptyNoticeTitle" text={emptyTitle} /></strong>
          <p><HomeCopy sourceKey="home.concertProgram.emptyNoticeDescription" text={emptyDescription} /></p>
          <TransitionLink to={getColorSampleHref('/notices')}>
            <HomeCopy sourceKey="home.concertProgram.emptyNoticeCtaLabel" text={emptyButtonLabel} />
            <span aria-hidden="true">→</span>
          </TransitionLink>
        </div>
      )}
    </aside>
  )
}
