import { useState } from 'react'
import { AdminModal } from './AdminModal'
import { Button } from '../common/Button'
import { blockLabels, type NoticePhotoDrafts } from './noticeArticleDraft'
import type { NoticeObject } from './noticeDocument'
import { getNoticeExternalUrl } from '../../lib/noticeResources'

export type NoticeObjectDraft = { block: NoticeObject; editing: boolean }

type Props = {
  draft: NoticeObjectDraft
  photos: NoticePhotoDrafts
  onClose: () => void
  onConfirm: (block: NoticeObject) => void
  onRemove: () => void
}

export function NoticeBlockInput({ draft, photos, onClose, onConfirm, onRemove }: Props) {
  const [block, setBlock] = useState(draft.block)
  const [error, setError] = useState('')
  const src = block.type === 'image' ? photos.imageUrl(block.url) : null
  const action = draft.editing ? '수정' : '삽입'

  function confirm() {
    if (block.type === 'link') {
      if (!block.text.trim()) return setError('링크에 표시할 문구를 적어 주세요.')
      const url = getNoticeExternalUrl(block.url)
      if (!url) return setError('http:// 또는 https://로 시작하는 주소를 입력하세요.')
      onConfirm({ ...block, text: block.text.trim(), url })
    } else {
      if (!src) return setError('먼저 사진을 선택해 주세요.')
      if (!block.alt.trim()) return setError('사진의 대체 텍스트를 적어 주세요.')
      onConfirm(block)
    }
  }

  return (
    <AdminModal isOpen title={blockLabels[block.type] + ' ' + action} onClose={onClose}
      footer={<div className="flex justify-end gap-3">
        {draft.editing && <button type="button" className="mr-auto min-h-11 px-3 text-state-error"
          onClick={onRemove}>{block.type === 'image' ? '사진' : '링크'} 삭제</button>}
        <Button onClick={onClose} variant="secondary" type="button">취소</Button>
        <Button onClick={confirm} type="button">{action}</Button>
      </div>}>
      <div className="notice-compose notice-compose__object" onChangeCapture={() => setError('')}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing && (event.target as HTMLInputElement).type !== 'file') {
            event.preventDefault()
            confirm()
          }
        }}>
        {block.type === 'image' ? <>
          {src && <img src={src} alt={block.alt || '선택한 사진'} />}
          <label>{src ? '사진 교체' : '사진 선택'} · JPG, PNG, WebP 5MB 이하
            <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="사진 선택"
              onChange={event => {
                const file = event.target.files?.[0]
                if (!file) return
                try {
                  setBlock({ ...block, url: photos.add(file) })
                  setError('')
                } catch (reason) {
                  event.target.value = ''
                  setError(reason instanceof Error ? reason.message : '사진을 다시 선택해 주세요.')
                }
              }} />
          </label>
          <label>대체 텍스트 (필수)
            <input value={block.alt} placeholder="사진 속 장면을 설명해 주세요" maxLength={300} required
              onChange={e => setBlock({ ...block, alt: e.target.value })} />
          </label>
          <label>사진 아래 설명
            <input value={block.caption} placeholder="예) 제12회 정기연주회 리허설"
              onChange={e => setBlock({ ...block, caption: e.target.value })} />
          </label>
          <small>사진은 공지사항을 저장할 때 업로드됩니다.</small>
        </> : <>
          <label>버튼 문구
            <input value={block.text} placeholder="예) 공연 예매하기" required
              onChange={e => setBlock({ ...block, text: e.target.value })} />
          </label>
          <label>연결 주소
            <input inputMode="url" autoCapitalize="off" value={block.url} placeholder="https://" required
              onChange={e => setBlock({ ...block, url: e.target.value })} />
          </label>
        </>}
        {error && <p role="alert">{error}</p>}
      </div>
    </AdminModal>
  )
}
