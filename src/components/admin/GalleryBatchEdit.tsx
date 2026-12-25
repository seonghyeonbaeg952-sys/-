import { memo, useCallback, useId, useRef, useState, type FormEvent } from 'react'
import { useGalleryUploadOptions } from '../../hooks/useGalleryUploadOptions'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import { updateGalleryCategories } from '../../lib/galleryBatchEdit'
import { getGalleryAlbumDetails, writeGalleryCategory } from '../../lib/galleryCategory'
import type { GalleryRow } from '../../types/cms'
import { Button } from '../common/Button'
import { AdminImagePreview } from './AdminImagePreview'
import { AdminModal } from './AdminModal'
import { GalleryAlbumFields } from './GalleryAlbumFields'
import './GalleryBatchUpload.css'
import './GalleryBatchEdit.css'

type EditProps = {
  rows: GalleryRow[]
  selected: ReadonlyMap<string, GalleryRow>
  onSelect: (rows: GalleryRow[], checked: boolean) => void
  onExclude: (ids: string[]) => void
  onSaved: () => void
}

type ChoiceProps = { row: GalleryRow; checked: boolean; onChange: (checked: boolean) => void }

export function GalleryPhotoChoice({ row, checked, onChange }: ChoiceProps) {
  const id = useId()
  return (
    <div className="gallery-choice">
      <input id={id} type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
      <AdminImagePreview alt={row.title || '갤러리 사진'} src={row.image_url} />
      <label htmlFor={id}>
        <span className="sr-only">{row.title || '제목 없음'} 사진 선택 · 표시 순서 {row.display_order}</span>
      </label>
    </div>
  )
}

function commonDestination(photos: GalleryRow[]) {
  const labels = photos.map(getGalleryAlbumDetails)
  const first = labels[0]
  return {
    parent: labels.every(item => item.parent === first.parent) ? first.parent : '',
    album: labels.every(item => item.album === first.album) ? first.album : '',
  }
}

function focusFeedback(element: HTMLParagraphElement | null) {
  element?.focus()
}

const SelectedPhoto = memo(function SelectedPhoto({ photo, index, error, disabled, onExclude }: {
  photo: GalleryRow
  index: number
  error?: string
  disabled: boolean
  onExclude: (id: string) => void
}) {
  const source = getGalleryAlbumDetails(photo)
  return (
    <li data-state={error ? 'failed' : undefined}>
      <AdminImagePreview src={photo.image_url} alt={photo.title || '갤러리 사진'} />
      <div>
        <p>{index + 1}. {photo.title || '제목 없음'}{!photo.is_visible && ' · 비공개'}</p>
        <p className="text-text-muted">{source.parent} / {source.album || '자동 분류'}</p>
        {error && <small>{error}</small>}
      </div>
      <button type="button" disabled={disabled} aria-label={`${index + 1}번 사진 제외`}
        onClick={() => onExclude(photo.id)}>제외</button>
    </li>
  )
})

type DialogProps = {
  photos: GalleryRow[]
  onExclude: EditProps['onExclude']
  onClose: () => void
  onSaved: () => void
}

function EditDialog({ photos, onExclude, onClose, onSaved }: DialogProps) {
  const id = useId()
  const lock = useRef(false)
  const { options, loadError, retry } = useGalleryUploadOptions()
  const [destination, setDestination] = useState(() => commonDestination(photos))
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState(() => new Map<string, string>())
  const [saved, setSaved] = useState(0)
  const parent = destination.parent.trim()
  const album = destination.album.trim()
  const category = writeGalleryCategory(parent, album)
  const hasErrors = photos.some(photo => errors.has(photo.id))
  const unchanged = !hasErrors && photos.every(row => row.category === category)
  useUnsavedChangesGuard({ enabled: saving || Boolean(photos.length && parent && album && !unchanged) })
  const removePhoto = useCallback((id: string) => {
    if (lock.current) return
    onExclude([id])
    if (photos.length === 1 && !saved) onClose()
  }, [onExclude, onClose, photos.length, saved])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (lock.current || !parent || !album || unchanged || !photos.length) return
    lock.current = true
    setSaving(true)
    try {
      const { savedIds, failures } = await updateGalleryCategories(photos, { parent, album })
      setErrors(new Map(failures.map(item => [item.id, item.error])))
      if (savedIds.length) {
        setSaved(count => count + savedIds.length)
        onExclude(savedIds)
        onSaved()
      }
    } catch {
      setErrors(new Map(photos.map(row => [row.id, '저장 여부를 확인하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.'])))
    } finally {
      lock.current = false
      setSaving(false)
    }
  }

  function close() {
    if (!lock.current) onClose()
  }

  return (
    <AdminModal isOpen onClose={close} title="대분류·앨범 일괄 변경" footer={
      <div className="gallery-batch__footer">
        <div role="status">
          {saving ? `사진 ${photos.length}장 변경 중…` : hasErrors
            ? `${saved}장 완료 · ${photos.length}장 확인 필요`
            : photos.length ? `사진 ${photos.length}장 선택` : `사진 ${saved}장을 변경했습니다.`}
        </div>
        <div className="gallery-batch__actions">
          {photos.length ? <>
            <Button disabled={saving} variant="secondary" onClick={close}>{saved ? '닫기' : '취소'}</Button>
            <Button disabled={saving || !parent || !album || unchanged} variant="gold" form={id} type="submit">
              {saving ? '변경 중…' : hasErrors ? `${photos.length}장 다시 시도` : `${photos.length}장 변경하기`}
            </Button>
          </> : <Button variant="gold" onClick={close}>완료</Button>}
        </div>
      </div>
    }>
      {photos.length ? (
        <form className="gallery-batch gallery-edit" onSubmit={submit} id={id}>
          <fieldset disabled={saving}>
            <legend>선택한 사진을 옮길 앨범</legend>
            {loadError ? <p role="alert">{loadError} 직접 입력하거나 <button type="button" onClick={retry}>다시 시도</button>해 주세요.</p>
              : !options && <p role="status">기존 앨범을 불러오고 있습니다.</p>}
            <GalleryAlbumFields albums={options?.albums ?? []} {...destination} requireParent locked={saved > 0}
              onChange={(parent, album) => setDestination({ parent, album })} />
            <p className="gallery-batch__hint">
              {!parent || !album ? '대분류와 앨범 이름을 모두 입력해 주세요.' : unchanged
                ? '현재와 같은 분류입니다. 다른 앨범을 선택하거나 이름을 수정해 주세요.'
                : '사진 파일, 제목, 촬영일, 관련 공연, 순서와 공개 여부는 그대로 유지됩니다.'}
            </p>
          </fieldset>
          {hasErrors && !saving && <p ref={focusFeedback} tabIndex={-1} role="alert">변경을 확인하지 못한 사진만 남겼습니다. 아래 사유를 확인해 주세요.</p>}
          <h3 className="font-semibold">선택한 사진과 현재 분류</h3>
          <ol>
            {photos.map((photo, index) => (
              <SelectedPhoto key={photo.id} photo={photo} index={index} error={errors.get(photo.id)}
                disabled={saving} onExclude={removePhoto} />
            ))}
          </ol>
        </form>
      ) : (
        <p ref={focusFeedback} tabIndex={-1} className="break-words" role="status">
          사진 {saved}장의 분류를 <strong>{parent} / {album}</strong>으로 변경했습니다.
        </p>
      )}
    </AdminModal>
  )
}

export function GalleryBatchEdit({ rows, selected, onSelect, onExclude, onSaved }: EditProps) {
  const [open, setOpen] = useState(false)
  const selectionStatus = useRef<HTMLParagraphElement>(null)
  function closeDialog() {
    setOpen(false)
    // After a successful move the trigger is disabled and cannot receive focus.
    if (!selected.size) selectionStatus.current?.focus({ preventScroll: true })
  }
  const checkedCount = rows.filter(row => selected.has(row.id)).length
  const outside = selected.size - checkedCount
  const all = rows.length > 0 && checkedCount === rows.length
  return (
    <>
      <div className="gallery-selection" data-active={selected.size > 0 || undefined}>
        <label>
          <input type="checkbox" disabled={!rows.length} checked={all}
            ref={input => { if (input) input.indeterminate = checkedCount > 0 && !all }}
            onChange={event => onSelect(rows, event.target.checked)} />
          이 페이지 전체 선택
        </label>
        <p ref={selectionStatus} tabIndex={-1} role="status">
          <strong>{selected.size}장 선택</strong>
          {outside > 0 && <span> · 목록 밖 {outside}장 포함</span>}
        </p>
        <div className="gallery-selection__actions">
          {selected.size > 0 && <Button size="sm" variant="ghost" onClick={() => onExclude([...selected.keys()])}>전체 해제</Button>}
          <Button size="sm" variant={selected.size ? 'gold' : 'secondary'} disabled={!selected.size} onClick={() => setOpen(true)}>
            대분류·앨범 변경
          </Button>
        </div>
      </div>
      {open && <EditDialog photos={[...selected.values()]} onSaved={onSaved} onExclude={onExclude} onClose={closeDialog} />}
    </>
  )
}
