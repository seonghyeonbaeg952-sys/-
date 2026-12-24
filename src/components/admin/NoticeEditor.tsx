import { useState } from 'react'
import { editNoticeArticle } from '../../lib/noticeArticle'
import { getNoticeImageUrl } from '../../lib/noticeResources'
import type { CmsMutationPayload } from '../../types/cms'
import { NoticeArticle } from '../notices/NoticeArticle'
import { NoticeBlockInput } from './NoticeBlockInput'
import { NoticeToolbar } from './NoticeToolbar'
import { stagedImagePreview } from './StagedImageFieldPreview'
import { templates, type NoticePhotoDrafts } from './noticeArticleDraft'
import { arrangeBlock } from './noticeCommands'
import { useNoticeEditor } from './useNoticeEditor'
import 'prosemirror-view/style/prosemirror.css'
import './notice-editor.css'

type Props = {
  id: string
  disabled: boolean
  values: Readonly<CmsMutationPayload>
  error?: string
  onChange: (value: string) => void
  photos: NoticePhotoDrafts
}

export function NoticeEditor({ id, values, disabled, onChange, photos, error }: Props) {
  const value = typeof values.content === 'string' ? values.content : ''
  const { mount, editor, state, run, insert, draft, setDraft, confirm, applyTemplate, message, updateInfo } =
    useNoticeEditor(value, photos, disabled, onChange)
  const [preview, setPreview] = useState(false)
  const { doc } = state
  const blank = doc.childCount === 1 && doc.firstChild?.type.name === 'paragraph' && !doc.firstChild.content.size
  const issue = error || message || (preview && photos.validate(value))
  const heading = typeof values.title === 'string' && values.title.trim() || '제목을 입력해 주세요'
  const coverUrl = typeof values.cover_image_url === 'string' ? values.cover_image_url : ''
  const cover = stagedImagePreview(coverUrl) ?? getNoticeImageUrl(coverUrl)

  function togglePreview() {
    setPreview(!preview)
    requestAnimationFrame(() => {
      if (preview) {
        const view = editor.current
        view?.focus()
        if (view) view.dispatch(view.state.tr.scrollIntoView())
      } else document.getElementById(id + '-paper')?.scrollIntoView({ block: 'start' })
    })
  }

  return (
    <fieldset className="notice-compose" disabled={disabled} tabIndex={-1} id={id}
      aria-label="공지 본문 편집기" aria-describedby={issue ? id + '-error' : undefined}>
      {!preview && <>
        {values.is_important === true && <label>중요 표시 종료일 (선택)
          <input type="date" value={doc.attrs.importantUntil} onChange={e => updateInfo('importantUntil', e.target.value)} />
          <small>한국 시간으로 해당 날짜까지 상단에 표시합니다. 비워 두면 계속 유지됩니다.</small>
        </label>}
        <label>요약 (선택)
          <input placeholder="목록과 본문 첫머리에 보일 한두 문장" maxLength={180} value={doc.attrs.summary}
            onChange={e => updateInfo('summary', e.target.value)} />
        </label>
        <div className="notice-compose__templates">
          <span>양식으로 시작</span>
          {templates.map(({ name }, i) => <button key={name} type="button" disabled={!blank}
            title={blank ? name + ' 양식 적용' : '본문이 비어 있을 때만 사용할 수 있습니다.'}
            onClick={() => applyTemplate(i)}>{name}</button>)}
        </div>
      </>}
      <div className="notice-compose__workspace">
        <NoticeToolbar state={state} run={run} insert={insert} preview={preview} togglePreview={togglePreview} />
        {issue && <p className="notice-compose__error" id={id + '-error'} role="alert">{issue}</p>}
        <div hidden={preview} ref={mount} data-empty={blank || undefined} className="notice-compose__surface" />
        {preview && <div className="notice-compose__paper" id={id + '-paper'}>
          <small>{values.is_visible ? '공개' : '비공개'}{values.is_important ? ' · 중요 공지' : ''}</small>
          <h2>{heading}</h2>
          {cover && <img alt="" src={cover} />}
          {!issue && <NoticeArticle article={photos.preview(editNoticeArticle(value))} />}
          {blank && !doc.attrs.summary && <p>아직 작성된 본문이 없습니다.</p>}
        </div>}
        {!preview && <div className="notice-compose__status">
          <span>Enter 새 문단 · Shift+Enter 줄바꿈</span>
          <span>{doc.textContent.length.toLocaleString('ko-KR')}자</span>
        </div>}
      </div>
      {!preview && <small>글자를 선택한 뒤 서식을 누르세요. 사진과 링크는 본문에서 눌러 수정할 수 있습니다.</small>}
      {draft && <NoticeBlockInput draft={draft} photos={photos} onClose={() => setDraft(null)} onConfirm={confirm}
        onRemove={() => { run(arrangeBlock('delete')); setDraft(null) }} />}
    </fieldset>
  )
}
