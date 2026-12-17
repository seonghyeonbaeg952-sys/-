import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { getNoticeExternalUrl, getNoticeImageUrl } from '../../lib/noticeResources'
import { uploadImage, validateImageFile } from '../../lib/storage'
import { Button } from '../common/Button'
import { AdminFormField } from './AdminFormField'
import { createImagePreview, releaseImagePreview } from './StagedImageFieldPreview'

export type StagedImageHandle = { prepare: () => Promise<string | null> }
type Selection = { file: File; url: string; saved?: string }
type Props = {
  id: string
  ref: Ref<StagedImageHandle>
  label: string
  folder: string
  disabled?: boolean
  value: string
  original: string
  onChange: (value: string | null) => void
}

export function StagedImageField({ id, ref, label, folder, disabled, value, original, onChange }: Props) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Selection>()
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const url = pending?.url || getNoticeImageUrl(value)
  const invalidUrl = Boolean(value && !url)
  const issue = error || (invalidUrl ? '이미지 주소를 확인해 주세요. http://, https:// 또는 /images/로 시작해야 합니다.' : '')

  useEffect(() => () => {
    if (pending) releaseImagePreview(pending.url)
  }, [pending])

  function select(file?: File) {
    if (!file || disabled) return
    setUploadError('')
    const check = validateImageFile(file)
    if (!check.data) {
      setError(check.error)
      return
    }
    const next = { file, url: createImagePreview(file) }
    setError('')
    setPending(next)
    onChange(next.url)
  }

  function replace(next: string) {
    setError('')
    setPending(undefined)
    setUploadError('')
    onChange(next)
  }

  useImperativeHandle(ref, () => ({
    async prepare() {
      const fail = (reason: string): never => {
        setUploadError(reason)
        fileInput.current?.focus()
        fileInput.current?.scrollIntoView({ block: 'center' })
        throw new Error(reason)
      }
      if (issue) return fail(issue)
      if (!pending) return url
      if (pending.saved) return pending.saved
      setUploadError('')
      const result = await uploadImage({ file: pending.file, folder })
      if (!result.data) return fail(result.error + ' 확인 후 저장을 다시 눌러 주세요.')
      const saved = getNoticeExternalUrl(result.data.publicUrl)
      if (!saved) return fail('올린 사진의 주소를 확인할 수 없습니다. 다시 시도해 주세요.')
      pending.saved = saved
      return saved
    },
  }))

  return (
    <div className="admin-staged-image md:col-span-2" data-dragging={dragging || undefined}
      onDragOver={e => { e.preventDefault(); if (!disabled) setDragging(true) }}
      onDragLeave={e => { if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setDragging(false) }}
      onDrop={e => {
        e.preventDefault()
        setDragging(false)
        if (disabled) return
        if (e.dataTransfer.files.length > 1) setError('사진은 한 번에 한 장씩 선택해 주세요.')
        else select(e.dataTransfer.files[0])
      }}>
      <label htmlFor={id} className="text-sm font-semibold text-navy-deep">{label}</label>
      <p id={id + '-help'} className="text-xs leading-5 text-text-muted">
        사진을 선택하거나 이곳에 끌어 놓으세요. 저장할 때 업로드됩니다. JPG, PNG, WebP · 최대 5MB
      </p>
      {url && <img key={url} src={url} alt={label + ' 미리보기'} onError={() => {
        if (pending) setError('사진을 미리 볼 수 없습니다. 다른 사진을 선택해 주세요.')
      }} />}
      <div className="admin-staged-image__actions">
        <label className="admin-staged-image__choose">
          <span>{value ? '사진 교체' : '사진 올리기'}</span>
          <input aria-label={label + ' 파일 선택'} aria-invalid={Boolean(issue || uploadError)}
            aria-describedby={id + '-help' + (issue || uploadError ? ' ' + id + '-error' : '')}
            ref={fileInput} id={id} type="file" disabled={disabled} accept="image/jpeg,image/png,image/webp"
            onChange={e => { select(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {value && <Button variant="secondary" type="button" size="sm" disabled={disabled} onClick={() => replace('')}>사진 제거</Button>}
        {(value !== original || issue) && <Button variant="ghost" type="button" size="sm" disabled={disabled}
          onClick={() => replace(original)}>{original ? '원래 사진으로' : '선택 취소'}</Button>}
      </div>
      {issue || uploadError ? <p role="alert" className="text-sm text-state-error" id={id + '-error'}>{issue || uploadError}</p>
        : pending ? <p role="status" className="text-sm text-text-muted">{pending.file.name} · 저장 전</p>
        : original && !value ? <p role="status">저장하면 사진 없이 표시됩니다.</p> : null}
      {!pending && <details open={invalidUrl || Boolean(value) || undefined}>
        <summary>이미지 주소로 등록</summary>
        <AdminFormField id={id + '-url'} disabled={disabled} label="이미지 주소" inputMode="url" placeholder="https://…"
          value={value} onChange={e => replace(e.target.value)} />
      </details>}
    </div>
  )
}
