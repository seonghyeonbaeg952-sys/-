import { useId } from 'react'
import type { getGalleryCatalog } from '../../lib/galleryCatalog'
import { getGalleryAlbumDetails } from '../../lib/galleryCategory'
import type { GalleryRow } from '../../types/cms'
import { Button } from '../common/Button'
import { OptimizedImage } from '../common/OptimizedImage'
import './GalleryCatalog.css'

type Filters = { parent: string; album: string; search: string }
type ControlProps = {
  result: ReturnType<typeof getGalleryCatalog>
  filters: Filters
  onChange: (next: Filters) => void
  grid: boolean
  onGridChange: (grid: boolean) => void
}

export function GalleryCatalogControls({ result, filters, onChange, grid, onGridChange }: ControlProps) {
  const { parent, album, search } = filters
  const missingParent = parent && !result.parents.some(entry => entry.value === parent)
  const missingAlbum = album && !result.albums.some(entry => entry.value === album)
  return (
    <div className="gallery-catalog">
      <div className="gallery-catalog__filters">
        <label>대분류
          <select value={parent} onChange={event => onChange({ parent: event.target.value, album: '', search })}>
            <option value="">전체 대분류</option>
            {missingParent && <option disabled value={parent}>선택한 대분류 없음</option>}
            {result.parents.map(entry => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
          </select>
        </label>
        <label>앨범
          <select value={album} onChange={event => onChange({ ...filters, album: event.target.value })}>
            <option value="">전체 앨범</option>
            {missingAlbum && <option disabled value={album}>선택한 앨범 없음</option>}
            {result.albums.map(entry => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
          </select>
        </label>
        <label>사진 제목
          <input aria-label="갤러리 제목 검색" type="search" placeholder="갤러리 제목 검색" value={search}
            onChange={event => onChange({ ...filters, search: event.target.value })} />
        </label>
      </div>
      <div className="gallery-catalog__bar">
        <p role="status">검색 결과 <strong>{result.rows.length}장</strong></p>
        <button type="button" disabled={!parent && !album && !search}
          onClick={() => onChange({ parent: '', album: '', search: '' })}>필터 초기화</button>
        <div role="group" aria-label="갤러리 보기 방식">
          <button type="button" aria-pressed={!grid} onClick={() => onGridChange(false)}>목록 보기</button>
          <button type="button" aria-pressed={grid} onClick={() => onGridChange(true)}>사진 보기</button>
        </div>
      </div>
    </div>
  )
}

type GridProps = {
  rows: GalleryRow[]
  selected: ReadonlyMap<string, GalleryRow>
  onSelect: (rows: GalleryRow[], checked: boolean) => void
  onEdit: (row: GalleryRow) => void
}

const previewSize = { width: 640, widths: [320, 480, 640, 960], quality: 78, resize: 'contain' as const }

export function GalleryCatalogGrid({ rows, selected, onSelect, onEdit }: GridProps) {
  const prefix = useId()
  return (
    <ul className="gallery-catalog-grid" aria-label="갤러리 사진">
      {rows.map(row => {
        const { parent, album } = getGalleryAlbumDetails(row)
        const title = row.title?.trim() || '제목 없음'
        const id = prefix + row.id
        return (
          <li key={row.id} data-selected={selected.has(row.id) || undefined}>
            <div className="gallery-catalog-grid__photo">
              <OptimizedImage
                alt={title} src={row.image_url} objectFit="contain" aspectRatio="3 / 2"
                className="admin-image-preview" fallbackLabel="이미지 준비 중"
                sizes="(max-width: 540px) 100vw, (max-width: 760px) 50vw, 320px"
                transform={previewSize}
              />
              <input id={id} type="checkbox" checked={selected.has(row.id)}
                onChange={event => onSelect([row], event.target.checked)} />
              <label htmlFor={id}>
                <span className="sr-only">{title} 사진 선택 · 표시 순서 {row.display_order}</span>
              </label>
            </div>
            <div className="gallery-catalog-grid__caption">
              <div>
                <strong>{title}</strong>
                <p>{!row.is_visible && <b>비공개 · </b>}{parent} / {album || '자동 분류'}</p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => onEdit(row)}>수정</Button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
