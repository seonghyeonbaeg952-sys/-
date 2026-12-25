import { useId } from 'react'
import type { GalleryUploadOptions } from '../../lib/galleryUploadOptions'

type Props = {
  albums: GalleryUploadOptions['albums']
  parent: string
  album: string
  onChange: (parent: string, album: string) => void
  requireParent?: boolean
  locked?: boolean
}

export function GalleryAlbumFields({ albums, parent, album, onChange, requireParent = false, locked = false }: Props) {
  const parentList = useId()
  const parents = Array.from(new Set(albums.map(option => option.parent)))
  const existing = albums.findIndex(option => option.parent === parent && option.album === album)
  const nonBlank = requireParent ? '.*\\S.*' : undefined

  return (
    <>
      {albums.length > 0 && !locked && (
        <label>기존 앨범에서 선택
          <select value={existing < 0 ? '' : String(existing)} onChange={event => {
            const selected = event.target.value ? albums[Number(event.target.value)] : undefined
            onChange(selected?.parent ?? '', selected?.album ?? '')
          }}>
            <option value="">새 앨범 직접 입력</option>
            {albums.map((entry, index) => (
              <option value={index} key={index}>{entry.parent} / {entry.album}</option>
            ))}
          </select>
        </label>
      )}
      <div className="gallery-batch__fields">
        <label>대분류{requireParent && ' *'}
          <input required={requireParent} pattern={nonBlank} disabled={locked} list={parentList}
            placeholder="예: 정기연주회" value={parent} onChange={event => onChange(event.target.value, album)} />
          <datalist id={parentList}>{parents.map(name => <option key={name} value={name} />)}</datalist>
        </label>
        <label>앨범 이름 *
          <input required pattern={nonBlank} disabled={locked} placeholder="예: 제12회 정기연주회"
            value={album} onChange={event => onChange(parent, event.target.value)} />
        </label>
      </div>
    </>
  )
}
