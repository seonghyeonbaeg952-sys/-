import { PublicCopyButton } from '../../components/common/PublicCopyButton'
import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import { workflowCopy, workflowDate, workflowTextLanguage } from '../../components/common/workflowCopy'
import { FormattedCopy } from '../../components/site-editor/FormattedCopy'
import { useSiteEditor } from '../../components/site-editor/useSiteEditor'
import { useRef, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router'

import { ErrorState } from '../../components/common/ErrorState'
import { LoadingState } from '../../components/common/LoadingState'
import { SeoHead } from '../../components/common/SeoHead'
import { OptimizedImage } from '../../components/common/OptimizedImage'
import { formatNoticeDate, getNoticeCategoryLabel } from '../../components/notices/noticeViewModel'
import { NoticeArticle } from '../../components/notices/NoticeArticle'
import { NoticeResources } from '../../components/notices/NoticeResources'
import { useNoticeDetailData } from '../../hooks/usePublicData'
import { noticeArticleText } from '../../lib/noticeArticle'
import { usePageCopy } from '../../components/site-editor/usePageCopy'
import '../../styles/notices-page.css'

export function NoticeDetailPage() {
  const { enabled, language, translate } = useSampleLanguage()
  const english = enabled && language === 'en'
  const { copy: copyText } = useSiteEditor()
  const t = usePageCopy('notice-detail')
  const { noticeId } = useParams()
  const [searchParams] = useSearchParams()
  const noticeData = useNoticeDetailData(noticeId)
  const [failedImage, setFailedImage] = useState('')
  const resources = useRef<HTMLDivElement>(null)
  const notice = noticeData.data?.is_visible ? noticeData.data : null
  const files = notice?.attachments?.length ?? 0
  // A translated or independently edited plain body supersedes stale blocks.
  const article = notice?.article && noticeArticleText(notice.article) === notice.content ? notice.article : null
  const listSearch = searchParams.toString()
  const { state } = useLocation()
  const listLocation = {
    pathname: '/notices',
    search: listSearch ? `?${listSearch}` : '',
    hash: state?.fromNoticeList && noticeId ? `#notice-row-${encodeURIComponent(noticeId)}` : '',
  }

  function showResources() {
    resources.current?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true })
    resources.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <div className="notices-page">
      <SeoHead
        description={article?.summary || notice?.content || translate('서울모테트청소년합창단 공지 상세')}
        image={notice?.cover_image_url}
        noIndex={!noticeData.isLoading && !notice}
        path={noticeId ? `/notices/${encodeURIComponent(noticeId)}` : '/notices'}
        title={notice?.title || translate('공지 상세')}
        type="article"
      />
      <div className="notices-page__detail notices-page__shell">
        <nav aria-label={copyText("notice-detail", "notice-detail.fixed.NoticeDetailPage.e282a8fa21", "현재 위치")} className="notices-page__breadcrumb">
          <Link to={listLocation}><span aria-hidden="true">←</span> <FormattedCopy page="notice-detail" id="notice-detail.list" text={t('list')}>{t('list')}</FormattedCopy></Link>
          <span aria-current="page" className="sr-only"><FormattedCopy page="notice-detail" id="notice-detail.title" text={t('title')}>{t('title')}</FormattedCopy></span>
          {notice && !noticeData.isLoading && !noticeData.error && (
            <PublicCopyButton target={{ type: 'notices', id: notice.id }} />
          )}
        </nav>
        {noticeData.isLoading ? (
          <div className="notices-page__state"><LoadingState label={t('loading')} /></div>
        ) : noticeData.error ? (
          <div className="notices-page__state" role="alert">
            <h1 className="sr-only">{t('title')}</h1>
            <ErrorState
              title={t('error')}
              description={t('connection')}
              action={<button className="notices-page__action" onClick={noticeData.refetch} type="button">{<FormattedCopy page="notice-detail" id="notice-detail.retry" text={t('retry')}>{t('retry')}</FormattedCopy>}</button>}
            />
          </div>
        ) : !notice ? (
          <div className="notices-page__state" role="status">
            <h1>{<FormattedCopy page="notice-detail" id="notice-detail.missing" text={t('missing')}>{t('missing')}</FormattedCopy>}</h1>
            <p>{<FormattedCopy page="notice-detail" id="notice-detail.missingHelp" text={t('missingHelp')}>{t('missingHelp')}</FormattedCopy>}</p>
          </div>
        ) : (
          <article className="notices-page__article">
            <div className="notices-page__meta">
              <span>
                {notice.is_important && <span className="notices-page__priority">
                  <FormattedCopy page="notice-detail" id="notice-detail.fixed.NoticeDetailPage.39b62d01a5" text={copyText("notice-detail", "notice-detail.fixed.NoticeDetailPage.39b62d01a5", "중요 공지")} />
                </span>}
                {(!notice.is_important || notice.category !== 'notice') &&
                  <FormattedCopy page="notice-detail" id={`notice-detail.category.${notice.category}`} text={copyText('notice-detail', `notice-detail.category.${notice.category}`, getNoticeCategoryLabel(notice.category))} />}
              </span>
              <time dateTime={notice.created_at}>{workflowDate(notice.created_at, formatNoticeDate(notice.created_at), english)}</time>
            </div>
            <h1 className="notices-page__detail-title" lang={workflowTextLanguage(notice.title, english)}>{notice.title}</h1>
            {files > 0 && (notice.cover_image_url || notice.content || article?.blocks.length) ? (
              <button type="button" aria-controls="notice-resources" className="notices-page__jump" onClick={showResources}>
                {notice.external_url ? t('resources') : t('attachments')}
                {!notice.external_url && <span>{files}</span>}
                <span aria-hidden="true">↓</span>
              </button>
            ) : null}
            {notice.cover_image_url ? (
              failedImage === notice.cover_image_url ? (
                <div className="notices-page__image-error" role="status">
                  <p>{<FormattedCopy page="notice-detail" id="notice-detail.imageError" text={t('imageError')}>{t('imageError')}</FormattedCopy>}</p>
                  <button className="notices-page__action" onClick={() => setFailedImage('')} type="button">{<FormattedCopy page="notice-detail" id="notice-detail.imageRetry" text={t('imageRetry')}>{t('imageRetry')}</FormattedCopy>}</button>
                </div>
              ) : <OptimizedImage
                alt={workflowCopy(translate, '{title} 대표 이미지', { title: notice.title })}
                className="notices-page__image"
                imageClassName="notices-page__detail-image"
                objectFit="contain"
                onError={() => setFailedImage(notice.cover_image_url)}
                sizes="(min-width: 1280px) 1084px, calc(100vw - 48px)"
                src={notice.cover_image_url}
                transform={{ quality: 85, resize: 'contain', width: 1280, widths: [640, 960, 1280] }}
              />
            ) : null}
            {article ? (
              <div lang={workflowTextLanguage(notice.content, english)}>
                <NoticeArticle article={article} />
              </div>
            ) : notice.content || (!notice.external_url && !notice.attachments?.length) ? (
              <div className="notices-page__body" lang={workflowTextLanguage(notice.content, english)}>{notice.content || <FormattedCopy page="notice-detail" id="notice-detail.bodyEmpty" text={t('bodyEmpty')}>{t('bodyEmpty')}</FormattedCopy>}</div>
            ) : null}
            {(files > 0 || notice.external_url) && (
              <div ref={resources} id="notice-resources">
                <NoticeResources key={notice.id} notice={notice} />
              </div>
            )}
          </article>
        )}
        <div className="notices-page__back">
          <Link className="notices-page__action" to={listLocation}>{<FormattedCopy page="notice-detail" id="notice-detail.back" text={t('back')}>{t('back')}</FormattedCopy>}</Link>
        </div>
      </div>
    </div>
  )
}
