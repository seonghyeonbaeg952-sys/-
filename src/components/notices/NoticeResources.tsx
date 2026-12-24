import { useRef, useState } from 'react'

import { downloadNoticeAttachment } from '../../lib/noticeAttachmentStorage'
import { getNoticeAttachmentName } from '../../lib/noticeResources'
import type { Notice } from '../../types/content'
import { FormattedCopy } from '../site-editor/FormattedCopy'
import { usePageCopy } from '../site-editor/usePageCopy'

type NoticeResourcesProps = {
  notice: Notice
}

export function NoticeResources({ notice }: NoticeResourcesProps) {
  const t = usePageCopy('notice-detail')
  const downloadLock = useRef(false)
  const [downloading, setDownloading] = useState('')
  const [downloadError, setDownloadError] = useState('')

  if (!notice.external_url && !notice.attachments?.length) return null

  async function download(path: string) {
    if (downloadLock.current) return
    downloadLock.current = true
    setDownloading(path)
    setDownloadError('')
    try {
      if (!await downloadNoticeAttachment(path)) setDownloadError(path)
    } catch {
      setDownloadError(path)
    } finally {
      downloadLock.current = false
      setDownloading('')
    }
  }

  return (
    <section aria-label={t('resources')} className="notices-page__resources">
      {notice.external_url ? <a className="notices-page__action" href={notice.external_url} rel="noopener noreferrer" target="_blank">
        <FormattedCopy page="notice-detail" id="notice-detail.relatedLink" text={t('relatedLink')} /> <span aria-hidden="true">→</span>
        <span className="sr-only">{t('newTab')}</span>
      </a> : null}
      {notice.attachments?.length ? <div className="notices-page__attachments">
        <h2><FormattedCopy page="notice-detail" id="notice-detail.attachments" text={t('attachments')} /></h2>
        <ul>
          {notice.attachments.map(path => <li key={path}>
            <button
              aria-disabled={Boolean(downloading)}
              className="notices-page__attachment"
              onClick={() => { void download(path) }}
              type="button"
            >
              <span>{getNoticeAttachmentName(path)}</span>
              <span>
                {downloading === path
                  ? <FormattedCopy page="notice-detail" id="notice-detail.downloading" text={t('downloading')} />
                  : <FormattedCopy page="notice-detail" id="notice-detail.download" text={t('download')} />}
                {' '}<span aria-hidden="true">↓</span>
              </span>
            </button>
            {downloadError === path ? <p className="notices-page__attachment-error" role="alert">
              <FormattedCopy page="notice-detail" id="notice-detail.downloadError" text={t('downloadError')} />
            </p> : null}
          </li>)}
        </ul>
      </div> : null}
    </section>
  )
}
