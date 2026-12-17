import { useRef, useState } from 'react'

import {
  editNoticeArticle, encodeNoticeArticle, noticeBlockLimit, textBlockTypes,
  type NoticeArticleData, type NoticeBlock, type TextBlockType,
} from '../../lib/noticeArticle'
import { getNoticeImageUrl } from '../../lib/noticeResources'
import type { CmsMutationPayload } from '../../types/cms'
import { NoticeArticle } from '../notices/NoticeArticle'
import { NoticeBlockInput } from './NoticeBlockInput'
import { stagedImagePreview } from './StagedImageFieldPreview'
import { blockLabels, emptyBlock, templateBlocks, templates, type NoticePhotoDrafts } from './noticeArticleDraft'
import './notice-editor.css'

type Props = {
  id: string
  disabled: boolean
  values: Readonly<CmsMutationPayload>
  error?: string
  onChange: (value: string) => void
  photos: NoticePhotoDrafts
}

type Kind = NoticeBlock['type']
const addTypes: Kind[] = ['paragraph', 'heading', 'image', 'link', 'bullet', 'quote', 'callout', 'numbered', 'subheading', 'divider']

export function NoticeEditor({ id, values, disabled, onChange, photos, error }: Props) {
  const value = typeof values.content === 'string' ? values.content : ''
  const article = editNoticeArticle(value)
  const { blocks } = article
  const [preview, setPreview] = useState(false)
  const [message, setMessage] = useState('')
  const [undo, setUndo] = useState<string[]>([])
  const [redo, setRedo] = useState<string[]>([])
  const lastField = useRef('')
  const lastBlock = useRef<number | null>(null)
  const root = useRef<HTMLFieldSetElement>(null)
  const blank = !blocks.length || (blocks.length === 1 && blocks[0].type === 'paragraph' && !blocks[0].text)
  const canAdd = blocks.length < noticeBlockLimit
  const issue = photos.validate(value)

  function change(next: NoticeArticleData, field = '') {
    const encoded = encodeNoticeArticle(next)
    if (encoded === value) return
    if (!field || lastField.current !== field) setUndo(previous => [...previous.slice(-39), value])
    lastField.current = field
    setRedo([])
    setMessage('')
    onChange(encoded)
  }

  function history(back: boolean) {
    const stack = back ? undo : redo
    const next = stack.at(-1)
    if (next === undefined) return
    lastField.current = ''
    lastBlock.current = null
    if (back) {
      setUndo(stack.slice(0, -1))
      setRedo([...redo, value])
    } else {
      setRedo(stack.slice(0, -1))
      setUndo([...undo, value])
    }
    setMessage(back ? '본문 변경을 취소했습니다.' : '본문 변경을 다시 적용했습니다.')
    onChange(next)
  }

  function arrange(next: NoticeBlock[], index: number, reason: string) {
    const items = next.length ? next : [emptyBlock('paragraph')]
    lastBlock.current = Math.min(index, items.length - 1)
    change({ ...article, blocks: items })
    setMessage(reason)
    requestAnimationFrame(() => {
      const item = root.current?.querySelectorAll<HTMLElement>('[data-compose-block]')[Math.min(index, items.length - 1)]
      const control = item?.querySelector<HTMLElement>('textarea, input')
      ;(control ?? item)?.focus({ preventScroll: true })
      item?.scrollIntoView({ block: 'nearest' })
    })
  }

  function add(type: Kind, position: number) {
    const next = blank ? [emptyBlock(type)] : blocks.toSpliced(position, 0, emptyBlock(type))
    arrange(next, blank ? 0 : position, blockLabels[type] + ' 추가')
  }

  function move(index: number, offset: number) {
    const next = blocks.toSpliced(index, 1).toSpliced(index + offset, 0, blocks[index])
    arrange(next, index + offset, (index + offset + 1) + '번째 위치로 옮겼습니다.')
  }

  const heading = typeof values.title === 'string' && values.title.trim() || '제목을 입력해 주세요'
  const coverUrl = typeof values.cover_image_url === 'string' ? values.cover_image_url : ''
  const cover = stagedImagePreview(coverUrl) ?? getNoticeImageUrl(coverUrl)
  return (
    <fieldset className="notice-compose" disabled={disabled} ref={root} tabIndex={-1} id={id}
      aria-label="공지 본문 편집기" aria-describedby={error ? id + '-error' : undefined}>
      <div className="notice-compose__bar">
        <strong>{preview ? '본문 미리보기' : '본문'}</strong>
        {!preview && <>
          {canAdd && <select className="notice-compose__quick" aria-label="편집 중인 블록 다음에 추가"
            value="" onChange={e => {
              const position = lastBlock.current === null ? blocks.length : lastBlock.current + 1
              if (e.target.value) add(e.target.value as Kind, position)
            }}>
            <option value="">＋ 추가</option>
            {addTypes.map(type => <option key={type} value={type}>{blockLabels[type]}</option>)}
          </select>}
          <button type="button" title="본문 변경 취소" disabled={!undo.length} onClick={() => history(true)}>실행 취소</button>
          <button type="button" disabled={!redo.length} onClick={() => history(false)}>다시 실행</button>
        </>}
        <button type="button" className="notice-compose__view" aria-pressed={preview} onClick={() => {
          setPreview(!preview)
          const index = preview ? lastBlock.current : null
          requestAnimationFrame(() => {
            const target = index === null ? null : root.current?.querySelectorAll('[data-compose-block]')[index]
            ;(target ?? root.current)?.scrollIntoView({ block: 'start' })
          })
        }}>{preview ? '편집으로' : '미리보기'}</button>
      </div>
      <span className="sr-only" role="status">{message}</span>
      {(error || (preview && issue)) && <p id={id + '-error'} role="alert">{error || issue}</p>}
      {preview ? (
        <div className="notice-compose__paper">
          <small>{values.is_visible ? '공개' : '비공개'}{values.is_important ? ' · 중요 공지' : ''}</small>
          <h2>{heading}</h2>
          {cover && <img alt="" src={cover} />}
          {!issue ? <NoticeArticle article={photos.preview(article)} /> : <p>위 항목을 확인한 뒤 미리보기를 다시 열어 주세요.</p>}
          {blank && !article.summary && <p>아직 작성된 본문이 없습니다.</p>}
        </div>
      ) : (
        <>
          {values.is_important === true && <label>중요 표시 종료일 (선택)
            <input type="date" value={article.importantUntil}
              onChange={e => change({ ...article, importantUntil: e.target.value }, 'date')} />
            <small>한국 시간으로 해당 날짜까지 상단에 표시한 뒤 일반 공지로 남습니다. 비워 두면 계속 유지됩니다.</small>
          </label>}
          <label>요약 (선택)
            <input placeholder="목록과 본문 첫머리에 보일 한두 문장" maxLength={180} value={article.summary}
              onChange={e => change({ ...article, summary: e.target.value }, 'summary')} />
          </label>
          {blank && <div className="notice-compose__templates">
            <span>양식으로 시작</span>
            {templates.map(({ name }, i) => <button key={name} type="button"
              onClick={() => arrange(templateBlocks(i), 1, name + ' 양식 적용')}>{name}</button>)}
          </div>}
          {blocks.map((block, i) => {
            const name = (i + 1) + '번째 ' + blockLabels[block.type]
            function update(next: NoticeBlock, field?: string) {
              change({ ...article, blocks: blocks.toSpliced(i, 1, next) }, field && i + '-' + field)
            }
            return (
              <div key={i}>
                <section className={'notice-compose__block is-' + block.type} aria-label={name} data-compose-block=""
                  key={block.type} tabIndex={-1} onFocusCapture={() => { lastBlock.current = i }}>
                  <div className="notice-compose__tools">
                    {'text' in block && block.type !== 'link'
                      ? <select aria-label={name + ' 형식'} value={block.type}
                          onChange={e => update({ type: e.target.value as TextBlockType, text: block.text })}>
                          {textBlockTypes.map(type => <option key={type} value={type}>{blockLabels[type]}</option>)}
                        </select>
                      : <strong>{blockLabels[block.type]}</strong>}
                    <button type="button" title="위로 이동" aria-label={name + ' 위로 이동'} disabled={!i}
                      onClick={() => move(i, -1)}>↑</button>
                    <button type="button" title="아래로 이동" aria-label={name + ' 아래로 이동'} disabled={i === blocks.length - 1}
                      onClick={() => move(i, 1)}>↓</button>
                    <button type="button" aria-label={name + ' 복제'} disabled={!canAdd || blank}
                      onClick={() => arrange(blocks.toSpliced(i, 0, block), i + 1, name + ' 복제')}>복제</button>
                    <button type="button" aria-label={name + ' 삭제'} disabled={blank}
                      onClick={() => arrange(blocks.toSpliced(i, 1), i, name + ' 삭제. 실행 취소로 복원할 수 있습니다.')}>삭제</button>
                  </div>
                  <NoticeBlockInput block={block} index={i} photos={photos} update={update} canAdd={canAdd}
                    split={(before, after) => arrange(blocks.toSpliced(i, 1,
                      { type: 'paragraph', text: before }, { type: 'paragraph', text: after }), i + 1, '문단 나누기')} />
                </section>
                {canAdd && i < blocks.length - 1 &&
                <select className="notice-compose__insert" aria-label={(i + 1) + '번째 블록 다음에 추가'}
                  value="" onChange={e => { if (e.target.value) add(e.target.value as Kind, i + 1) }}>
                  <option value="">＋ 사이에 추가</option>
                  {addTypes.map(type => <option key={type} value={type}>{blockLabels[type]}</option>)}
                </select>}
              </div>
            )
          })}
          {canAdd ? <div className="notice-compose__add" role="group" aria-label="본문에 추가">
            {addTypes.map(type => <button key={type} type="button"
              onClick={() => add(type, blocks.length)}>＋ {blockLabels[type]}</button>)}
          </div> : <small>본문은 최대 {noticeBlockLimit}개 블록으로 작성할 수 있습니다.</small>}
          <small>문구를 선택해 굵게 또는 형광펜을 누르세요. 본문 사진은 공지를 저장할 때 업로드됩니다.</small>
        </>
      )}
    </fieldset>
  )
}
