import { useState } from 'react'
import type { NoticeArticleData, NoticeBlock } from '../../lib/noticeArticle'
import { OptimizedImage } from '../common/OptimizedImage'
import { usePageCopy } from '../site-editor/usePageCopy'
import { NoticeText } from './NoticeText'
import './NoticeArticle.css'

function ArticleImage({ block }: { block: Extract<NoticeBlock, { type: 'image' }> }) {
  const t = usePageCopy('notice-detail')
  const [failed, setFailed] = useState(false)

  return (
    <figure>
      {failed ? (
        <div className="notice-article__image-error">
          <p role="status">{t('imageError')} {block.alt}</p>
          <button type="button" onClick={() => setFailed(false)}>{t('imageRetry')}</button>
        </div>
      ) : (
        <OptimizedImage
          alt={block.alt}
          decorative={!block.alt.trim()}
          className="notice-article__image"
          objectFit="contain"
          onError={() => setFailed(true)}
          sizes="(min-width: 880px) 832px, calc(100vw - 48px)"
          src={block.url}
          transform={{ quality: 85, resize: 'contain', width: 1280, widths: [480, 832, 1280] }}
        />
      )}
      {block.caption && <figcaption>{block.caption}</figcaption>}
    </figure>
  )
}

export function NoticeArticle({ article }: { article: NoticeArticleData }) {
  const t = usePageCopy('notice-detail')
  return (
    <div className="notice-article">
      {article.summary && <p className="notice-article__summary">{article.summary}</p>}
      {article.blocks.map((block, index) => {
        switch (block.type) {
          case 'heading': return <h2 key={index}><NoticeText text={block.text} /></h2>
          case 'subheading': return <h3 key={index}><NoticeText text={block.text} /></h3>
          case 'paragraph': return <p key={index}><NoticeText text={block.text} /></p>
          case 'quote': return <blockquote key={index}><NoticeText text={block.text} /></blockquote>
          case 'callout': return <p key={index} className="notice-article__callout"><NoticeText text={block.text} /></p>
          case 'divider': return <hr key={index} />
          case 'bullet':
          case 'numbered': {
            const List = block.type === 'bullet' ? 'ul' : 'ol'
            const items = block.text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
            return items.length ? <List key={index}>{items.map((item, i) => <li key={i}><NoticeText text={item} /></li>)}</List> : null
          }
          case 'image': return block.url ? <ArticleImage key={`${index}:${block.url}`} block={block} /> : null
          case 'link': return block.url ? (
            <a key={index} href={block.url} target="_blank" rel="noopener noreferrer">
              <span>{block.text || block.url}</span>
              <span aria-hidden="true">↗</span>
              <span className="sr-only">{t('newTab')}</span>
            </a>
          ) : null
        }
      })}
    </div>
  )
}
