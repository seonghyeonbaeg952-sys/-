import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { useConcertOptions } from '../../hooks/useConcertOptions'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import { getGalleryCollection } from '../../lib/galleryCategory'
import { loadGalleryUploadOptions, type GalleryUploadOptions } from '../../lib/galleryUploadOptions'
import { Button } from '../common/Button'
import { AdminModal } from './AdminModal'
import { runGalleryBatch, selectGalleryFiles, type GalleryBatchItem } from './galleryBatchQueue'
import './GalleryBatchUpload.css'

type Props = { concerts: ReturnType<typeof useConcertOptions>; onSaved: () => void }
const statusText = { pending: '대기', uploading: '업로드 중', saving: '저장 중', saved: '등록 완료', failed: '등록 실패' }

function Thumbnail({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(file)
    if (image.current) image.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <img ref={image} alt="" loading="lazy" decoding="async" />
}

function BatchDialog({ concerts, onSaved, onClose }: Props & { onClose: () => void }) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const active = useRef<AbortController | null>(null)
  const [options, setOptions] = useState<GalleryUploadOptions>()
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)
  const [parent, setParent] = useState('')
  const [album, setAlbum] = useState('')
  const [visible, setVisible] = useState(true)
  const [order, setOrder] = useState('')
  const [takenAt, setTakenAt] = useState('')
  const [concert, setConcert] = useState('')
  const [items, setItems] = useState<GalleryBatchItem[]>([])
  const [rejected, setRejected] = useState<string[]>([])
  const [phase, setPhase] = useState<'select' | 'running' | 'stopping' | 'review'>('select')
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const running = phase === 'running' || phase === 'stopping'
  const locked = phase !== 'select'
  const saved = items.filter(item => item.status === 'saved').length
  const failed = items.filter(item => item.status === 'failed').length
  const remaining = items.length - saved
  const complete = items.length > 0 && remaining === 0
  const albums = options?.albums ?? []
  const parents = Array.from(new Set(albums.map(option => option.parent)))
  const existing = albums.findIndex(option => option.parent === parent && option.album === album)
  const start = order === '' ? options?.nextOrder : Number(order)
  const finalOrder = start === undefined ? null : start + Math.max(0, items.length - 1)
  useUnsavedChangesGuard({ enabled: remaining > 0 })

  useEffect(() => {
    let current = true
    const unavailable = '기존 앨범과 순서를 불러오지 못했습니다. 다시 시도하거나 시작 순서를 직접 입력해 주세요.'
    void loadGalleryUploadOptions().then(result => {
      if (!current) return
      if (result.data) setOptions(result.data)
      else setLoadError(unavailable)
    }).catch(() => { if (current) setLoadError(unavailable) })
    return () => { current = false }
  }, [reload])

  useEffect(() => () => active.current?.abort(), [])

  function close() {
    if (active.current) return
    if (remaining) {
      const message = items.some(item => item.receipt)
        ? '저장이 확인되지 않은 사진이 있습니다. 지금 닫으면 업로드한 파일이 저장소에 남을 수 있습니다. 다시 시도하지 않고 닫을까요?'
        : `아직 등록하지 않은 사진 ${remaining}장이 있습니다. 선택을 취소하고 닫을까요?`
      if (!window.confirm(message)) return
    }
    onClose()
  }

  function addFiles(selection: FileList | null) {
    if (!selection?.length || locked) return
    const { accepted, rejected: skipped } = selectGalleryFiles(items, Array.from(selection))
    setRejected(skipped)
    setItems(current => [...current, ...accepted])
    setError('')
  }

  function move(index: number, direction: number) {
    setItems(current => {
      const next = [...current]
      next.splice(index + direction, 0, ...next.splice(index, 1))
      return next
    })
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (active.current || complete) return
    if (!album.trim()) return setError('사진을 모아 둘 앨범 이름을 입력해 주세요.')
    if (!items.length) return setError('등록할 사진을 선택해 주세요.')
    if (start === undefined || !Number.isInteger(start) || start < 0 || finalOrder === null || finalOrder > 2147483647) {
      return setError('추가 설정에서 시작 순서를 확인해 주세요. 마지막 순서는 2,147,483,647 이하여야 합니다.')
    }
    const controller = new AbortController()
    active.current = controller
    setPhase('running')
    setOrder(String(start))
    setError('')
    try {
      const count = await runGalleryBatch(items, {
        parent: parent.trim(), album: album.trim(), isVisible: visible,
        takenAt, relatedConcertId: concert,
      }, start, controller.signal, (index, entry) => {
        setItems(current => {
          const updated = [...current]
          updated[index] = entry
          return updated
        })
      })
      if (count) onSaved()
    } finally {
      active.current = null
      setPhase('review')
    }
  }

  const summary = complete ? `${saved}장 모두 등록했습니다.` : locked
    ? `전체 ${items.length}장 중 ${saved}장 완료${failed ? ` · ${failed}장 실패` : ''}`
    : `사진 ${items.length}장 선택`
  const submitLabel = !locked
    ? (items.length ? `사진 ${items.length}장 등록` : '사진 등록')
    : failed === remaining ? `실패한 ${failed}장 다시 시도` : `남은 ${remaining}장 계속 등록`

  return (
    <AdminModal isOpen onClose={close} title="사진 여러 장 등록" footer={
      <div className="gallery-batch__footer">
        <div role="status" aria-live="polite">
          <strong>{summary}</strong>
          {locked && <progress aria-label="사진 등록 진행률" value={saved} max={items.length} />}
        </div>
        <div className="gallery-batch__actions">
          {running ? (
            <Button disabled={phase === 'stopping'} onClick={() => { active.current?.abort(); setPhase('stopping') }} variant="secondary">
              {phase === 'stopping' ? '진행 중인 사진 저장 중' : '남은 사진 일시정지'}
            </Button>
          ) : complete ? <Button onClick={close} variant="gold">완료</Button> : (
            <>
              <Button onClick={close} variant="secondary">{locked ? '닫기' : '취소'}</Button>
              <Button disabled={!items.length || (start === undefined && !loadError)} type="submit" form={id} variant="gold">{submitLabel}</Button>
            </>
          )}
        </div>
      </div>
    }>
      <form className="gallery-batch" id={id} onSubmit={submit}>
        <fieldset disabled={locked}>
          <legend>모든 사진에 적용</legend>
          {loadError && !locked ? (
            <p role="alert">{loadError} <button type="button" onClick={() => { setLoadError(''); setReload(value => value + 1) }}>다시 시도</button></p>
          ) : !options && !locked ? <p role="status">기존 앨범을 불러오고 있습니다.</p> : null}
          {albums.length > 0 && !locked && (
            <label>기존 앨범에서 선택
              <select value={existing < 0 ? '' : String(existing)} onChange={event => {
                const selected = event.target.value ? albums[Number(event.target.value)] : undefined
                setParent(selected?.parent ?? '')
                setAlbum(selected?.album ?? '')
                setError('')
              }}>
                <option value="">새 앨범 직접 입력</option>
                {albums.map((entry, index) => (
                  <option value={index} key={index}>{entry.parent} / {entry.album}</option>
                ))}
              </select>
            </label>
          )}
          <div className="gallery-batch__fields">
            <label>대분류
              <input list={id + '-parents'} placeholder="예: 정기연주회" value={parent} onChange={event => setParent(event.target.value)} />
              <datalist id={id + '-parents'}>{parents.map(name => <option key={name} value={name} />)}</datalist>
            </label>
            <label>앨범 이름 *
              <input required placeholder="예: 제12회 정기연주회" value={album} onChange={event => { setAlbum(event.target.value); setError('') }} />
            </label>
          </div>
          <p className="gallery-batch__hint">
            {!parent.trim() && `대분류는 ‘${getGalleryCollection('', album, album)}’으로 자동 지정됩니다. `}
            앨범 이름이 각 사진의 제목이 됩니다. 등록 후 한 장씩 수정할 수 있습니다.
          </p>
          <details open={loadError ? true : undefined}>
            <summary>추가 설정 · 촬영일, 관련 공연, 시작 순서</summary>
            <div className="gallery-batch__fields">
              <label>촬영일<input type="date" value={takenAt} onChange={event => setTakenAt(event.target.value)} /></label>
              <label>시작 순서<input type="number" min="0" step="1" value={order} placeholder={String(options?.nextOrder ?? 0)} onChange={event => { setOrder(event.target.value); setError('') }} /></label>
            </div>
            <label>관련 공연
              <select value={concert} disabled={concerts.isLoading || Boolean(concerts.error)} onChange={event => setConcert(event.target.value)}>
                {concerts.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            {concerts.error && <p role="status">공연 목록을 불러오지 못했습니다. 등록 후 연결할 수 있습니다.</p>}
          </details>
          <label className="gallery-batch__visibility">
            <input type="checkbox" checked={visible} onChange={event => setVisible(event.target.checked)} />
            등록한 사진을 홈페이지에 공개
          </label>
          {!visible && <p className="gallery-batch__hint">갤러리 목록에서 숨겨도 이미지 주소가 있으면 사진을 볼 수 있습니다.</p>}
        </fieldset>

        {!locked && <>
          <input hidden type="file" accept="image/jpeg,image/png,image/webp" multiple ref={input} onChange={event => {
            addFiles(event.currentTarget.files)
            event.currentTarget.value = ''
          }} />
          <button className="gallery-batch__drop" type="button" data-dragging={dragging || undefined}
            onClick={() => input.current?.click()}
            onDragOver={event => { event.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={event => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files) }}>
            <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6" />
            </svg>
            <strong>{items.length ? '사진 더 선택하기' : '사진 선택하기'}</strong>
            <span>여러 장을 선택하거나 여기에 끌어 놓으세요. JPG, PNG, WebP · 한 장당 5MB 이하</span>
          </button>
          {rejected.length > 0 && <div role="alert">
            <strong>선택에서 제외된 파일 {rejected.length}개</strong>
            {rejected.map((reason, index) => <p key={index}>{reason}</p>)}
          </div>}
        </>}
        {error && <p role="alert">{error}</p>}
        {failed > 0 && <p role="alert">실패한 사진의 사유를 확인해 주세요. 다시 시도할 때 등록된 사진은 건너뜁니다.</p>}
        {items.length > 0 && <>
          <div className="gallery-batch__list-heading">
            <strong>{locked ? '사진별 등록 상태' : '등록 순서'}</strong>
            {!locked && <button type="button" onClick={() => { setItems([]); setRejected([]) }}>전체 선택 취소</button>}
          </div>
          <ol>
            {items.map((item, index) => (
              <li key={item.key} data-state={item.status}>
                <Thumbnail file={item.file} />
                <div>
                  <p>{index + 1}. {item.file.name}</p>
                  <small>{item.error || (locked ? statusText[item.status] : `${Math.ceil(item.file.size / 1024).toLocaleString()} KB`)}</small>
                </div>
                {!locked && <div className="gallery-batch__sort">
                  <button type="button" aria-label={`${item.file.name} 위로 이동`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
                  <button type="button" aria-label={`${item.file.name} 아래로 이동`} disabled={index === items.length - 1} onClick={() => move(index, 1)}>↓</button>
                  <button type="button" aria-label={`${item.file.name} 선택 취소`} onClick={() => setItems(current => current.filter(row => row.key !== item.key))}>제외</button>
                </div>}
              </li>
            ))}
          </ol>
        </>}
      </form>
    </AdminModal>
  )
}

export function GalleryBatchUpload(props: Props) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="gold" onClick={() => setOpen(true)}>사진 여러 장 등록</Button>
      {open && <BatchDialog {...props} onClose={() => setOpen(false)} />}
    </>
  )
}
