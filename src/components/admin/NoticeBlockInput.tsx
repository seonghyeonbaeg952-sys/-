import { useRef, useState } from 'react'
import type { NoticeBlock } from '../../lib/noticeArticle'
import { blockLabels, type NoticePhotoDrafts } from './noticeArticleDraft'

type Props = {
  block: NoticeBlock
  index: number
  photos: NoticePhotoDrafts
  update: (next: NoticeBlock, field?: string) => void
  split: (before: string, after: string) => void
  canAdd: boolean
}

export function NoticeBlockInput({ block, index, photos, update, split, canAdd }: Props) {
  const input = useRef<HTMLTextAreaElement>(null)
  const [error, setError] = useState('')
  const name = (index + 1) + '번째 ' + blockLabels[block.type]
  if (block.type === 'divider') return <hr />
  if (block.type === 'image') {
    const src = photos.imageUrl(block.url)
    return (
      <div className="notice-compose__photo">
        {src && <img src={src} alt={block.alt || '선택한 사진'} />}
        <label>{src ? '사진 교체' : '사진 선택'} · JPG, PNG, WebP 5MB 이하
          <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={name + ' 파일 선택'}
            onChange={event => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (!file) return
              try {
                update({ ...block, url: photos.add(file) })
                setError('')
              } catch (reason) {
                setError(reason instanceof Error ? reason.message : '사진을 다시 선택해 주세요.')
              }
            }} />
        </label>
        {error && <p role="alert">{error}</p>}
        <label>대체 텍스트 (필수)
          <input value={block.alt} placeholder="사진 속 장면을 설명해 주세요" maxLength={300}
            onChange={e => update({ ...block, alt: e.target.value }, 'alt')} />
        </label>
        <label>사진 아래 설명
          <input value={block.caption} placeholder="예) 제12회 정기연주회 리허설"
            onChange={e => update({ ...block, caption: e.target.value }, 'caption')} />
        </label>
      </div>
    )
  }
  if (block.type === 'link') return (
    <>
      <label>버튼 문구
        <input value={block.text} placeholder="예) 공연 예매하기" onChange={e => update({ ...block, text: e.target.value }, 'label')} />
      </label>
      <label>연결 주소
        <input inputMode="url" autoCapitalize="off" placeholder="https://" value={block.url}
          onChange={e => update({ ...block, url: e.target.value }, 'url')} />
      </label>
    </>
  )

  const list = block.type === 'bullet' || block.type === 'numbered'
  const title = block.type === 'heading' || block.type === 'subheading'
  function emphasize(marker: string, placeholder: string) {
    const area = input.current
    if (!area || !('text' in block)) return
    let { selectionStart: start, selectionEnd: end } = area
    const text = block.text
    if (start >= 2 && text.slice(start - 2, start) === marker && text.slice(end, end + 2) === marker) {
      start -= 2
      end += 2
    }
    const selection = text.slice(start, end)
    const clear = selection.length > 4 && selection.startsWith(marker) && selection.endsWith(marker)
    const content = clear ? selection.slice(2, -2) : selection || placeholder
    if (/[\r\n*=]/.test(content)) {
      setError('한 줄 안에서 꾸밀 문구만 선택해 주세요. 이미 적용한 서식은 같은 버튼으로 해제할 수 있습니다.')
      return
    }
    setError('')
    const replacement = clear ? content : marker + content + marker
    update({ ...block, text: text.slice(0, start) + replacement + text.slice(end) })
    const offset = clear ? start : start + marker.length
    requestAnimationFrame(() => {
      area.focus()
      area.setSelectionRange(offset, offset + content.length)
    })
  }

  return (
    <>
      <textarea ref={input} value={block.text} aria-label={name}
        rows={title ? 1 : list ? 3 : 4}
        placeholder={list ? '항목마다 줄을 바꿔 주세요.' : title ? '제목을 입력하세요' : '내용을 입력하세요'}
        onChange={e => { setError(''); update({ ...block, text: e.target.value }, 'text') }} />
      <div className="notice-compose__formats">
        <button type="button" onClick={() => emphasize('**', '굵은 글씨')}><b>굵게</b></button>
        <button type="button" onClick={() => emphasize('==', '강조할 문구')}><mark>형광펜</mark></button>
        {block.type === 'paragraph' && canAdd &&
          <button type="button" title="커서 위치부터 새 문단으로 나눕니다" onClick={() => {
            const start = input.current?.selectionStart ?? block.text.length
            split(block.text.slice(0, start), block.text.slice(start))
          }}>문단 나누기</button>}
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  )
}
