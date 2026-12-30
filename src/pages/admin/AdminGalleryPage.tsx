import { useMemo, useState } from 'react'

import { AdminCrudListPage } from '../../components/admin/AdminCrudListPage'
import { GalleryBatchEdit, GalleryPhotoChoice } from '../../components/admin/GalleryBatchEdit'
import { GalleryBatchUpload } from '../../components/admin/GalleryBatchUpload'
import { GalleryCatalogControls, GalleryCatalogGrid } from '../../components/admin/GalleryCatalog'
import type { AdminFieldConfig } from '../../components/admin/AdminRecordForm'
import type { AdminTableColumn } from '../../components/admin/AdminTable'
import { useConcertOptions } from '../../hooks/useConcertOptions'
import { getGalleryCatalog } from '../../lib/galleryCatalog'
import { getGalleryAlbumDetails, readGalleryCategory, writeGalleryCategory } from '../../lib/galleryCategory'
import { loadGalleryRows } from '../../lib/galleryUploadOptions'
import type { CmsMutationPayload, GalleryRow } from '../../types/cms'

function prepareInitialData(row: GalleryRow) {
  const { parent, album } = readGalleryCategory(row.category)
  return { ...row, parent_category: parent, category: album }
}

function preparePayload({ parent_category, category, ...fields }: CmsMutationPayload) {
  return {
    ...fields,
    category: writeGalleryCategory(
      typeof parent_category === 'string' ? parent_category : '',
      typeof category === 'string' ? category : '',
    ),
  }
}

const detailColumns = [
  { header: '제목', value: 'title' },
  { header: '대분류', render: (row) => getGalleryAlbumDetails(row).parent },
  {
    header: '앨범',
    render: (row) => {
      const { album, automatic } = getGalleryAlbumDetails(row)
      return automatic ? album ? `${album} (자동)` : '자동' : album
    },
  },
  { header: '촬영일', value: 'taken_at' },
  { header: '순서', value: 'display_order' },
] satisfies Array<AdminTableColumn<GalleryRow>>

export function AdminGalleryPage() {
  const concertOptions = useConcertOptions()
  const [filters, setFilters] = useState({ parent: '', album: '', search: '' })
  const [grid, setGrid] = useState(false)
  const catalog = useMemo(() => ({
    load: loadGalleryRows,
    build(rows: GalleryRow[]) {
      const { parent, album, search } = filters
      const result = getGalleryCatalog(rows, parent, album, search)
      return {
        rows: result.rows,
        key: JSON.stringify([parent, album, search]),
        controls: (
          <GalleryCatalogControls
            result={result} filters={filters} onChange={setFilters}
            grid={grid} onGridChange={setGrid}
          />
        ),
      }
    },
  }), [filters, grid])
  const [selected, setSelected] = useState(() => new Map<string, GalleryRow>())
  function exclude(ids: string[]) {
    setSelected(current => {
      const next = new Map(current)
      for (const id of ids) next.delete(id)
      return next
    })
  }
  function select(rows: GalleryRow[], checked: boolean) {
    if (!checked) return exclude(rows.map(row => row.id))
    setSelected(current => {
      const next = new Map(current)
      for (const row of rows) next.set(row.id, row)
      return next
    })
  }
  const columns: Array<AdminTableColumn<GalleryRow>> = [
    {
      header: '사진 선택',
      render: row => <GalleryPhotoChoice row={row} checked={selected.has(row.id)} onChange={checked => select([row], checked)} />,
    },
    ...detailColumns,
  ]
  const fields = useMemo<Array<AdminFieldConfig<GalleryRow>>>(
    () => [
      { name: 'title', label: '제목', type: 'text' },
      {
        name: 'parent_category',
        label: '대분류',
        type: 'text',
        placeholder: '예: 정기연주회',
        description: '원하는 분류명을 직접 입력하세요. 비워 두면 앨범 이름에서 정기연주회, 비전투어, 수련회를 찾고, 앨범 이름이 없으면 사진 제목으로 분류합니다.',
      },
      {
        name: 'category',
        label: '앨범 이름',
        type: 'text',
        placeholder: '예: 제12회 정기연주회',
        description: '같은 대분류에서 앨범 이름이 같으면 사진 제목이 달라도 함께 표시됩니다. 비워 두면 관련 공연이나 제목과 촬영일로 묶습니다.',
      },
      {
        name: 'image_url',
        label: '갤러리 이미지',
        type: 'image',
        folder: 'gallery',
        description:
          '갤러리 사진을 업로드하거나 외부 이미지 URL을 입력할 수 있습니다.',
      },
      { name: 'description', label: '설명', type: 'textarea', rows: 4 },
      { name: 'taken_at', label: '촬영일', type: 'date' },
      concertOptions.error
        ? {
            name: 'related_concert_id',
            label: '관련 공연 ID',
            type: 'text',
            description: `공연 목록을 불러오지 못해 직접 ID 입력으로 표시합니다. ${concertOptions.error}`,
          }
        : {
            name: 'related_concert_id',
            label: '관련 공연',
            type: 'select',
            options: concertOptions.options,
            readOnly: concertOptions.isLoading,
            description: concertOptions.isLoading
              ? '공연 목록을 불러오는 중입니다.'
              : '공연 관리에 등록된 공연과 연결합니다.',
          },
      { name: 'display_order', label: '표시 순서', type: 'number' },
      { name: 'is_visible', label: '공개 여부', type: 'switch' },
    ],
    [concertOptions.error, concertOptions.isLoading, concertOptions.options],
  )

  return (
    <AdminCrudListPage
      catalog={catalog}
      columns={columns}
      defaultValues={{ display_order: 0, is_visible: true }}
      description="사진을 대분류와 앨범으로 나누고 관련 공연과 공개 여부를 관리합니다."
      emptyMessage={filters.parent || filters.album || filters.search.trim()
        ? '조건에 맞는 사진이 없습니다. 필터를 초기화하거나 다른 검색어를 입력해 주세요.'
        : '등록된 갤러리 사진이 없습니다.'}
      fields={fields}
      info="사진을 선택하면 대분류와 앨범을 한 번에 변경할 수 있습니다. 필터나 보기 방식을 바꾸고 다른 페이지로 이동해도 선택이 유지됩니다."
      onRowChanged={id => exclude([id])}
      order={{ column: 'display_order', ascending: true }}
      prepareInitialData={prepareInitialData}
      preparePayload={preparePayload}
      renderCreateAction={refresh => (
        <GalleryBatchUpload concerts={concertOptions} onSaved={refresh} />
      )}
      renderListActions={(rows, refresh) => (
        <GalleryBatchEdit rows={rows} selected={selected} onSelect={select} onExclude={exclude} onSaved={refresh} />
      )}
      renderGrid={grid ? (rows, edit) => (
        <GalleryCatalogGrid rows={rows} selected={selected} onSelect={select} onEdit={edit} />
      ) : undefined}
      table="gallery"
      title="갤러리 관리"
    />
  )
}
