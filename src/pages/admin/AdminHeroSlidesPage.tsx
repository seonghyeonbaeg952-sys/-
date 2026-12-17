import { AdminCrudListPage } from '../../components/admin/AdminCrudListPage'
import { AdminImagePreview } from '../../components/admin/AdminImagePreview'
import type { AdminFieldConfig } from '../../components/admin/AdminRecordForm'
import type { AdminTableColumn } from '../../components/admin/AdminTable'
import type { HeroSlideRow } from '../../types/cms'

const fields = [
  { name: 'title', label: '관리용 제목', type: 'text', required: true },
  {
    name: 'image_url',
    label: '슬라이드 이미지',
    type: 'image',
    folder: 'hero',
    description:
      '홈 첫 화면에 사용할 가로 사진을 올리세요. 이미지 선택 후 업로드 버튼을 눌러 주세요.',
  },
  {
    name: 'image_alt',
    label: '이미지 대체 텍스트',
    type: 'text',
    description:
      '사진 속 장면을 설명하세요. 비워 두면 관리용 제목을 사용합니다.',
  },
  { name: 'display_order', label: '표시 순서', type: 'number' },
  { name: 'is_visible', label: '공개 여부', type: 'switch' },
] satisfies Array<AdminFieldConfig<HeroSlideRow>>

const columns = [
  {
    header: '이미지',
    render: (row) => (
      <AdminImagePreview
        alt={row.image_alt || `${row.title} 슬라이드 이미지`}
        src={row.image_url}
      />
    ),
  },
  { header: '제목', value: 'title' },
  { header: '순서', value: 'display_order' },
] satisfies Array<AdminTableColumn<HeroSlideRow>>

export function AdminHeroSlidesPage() {
  return (
    <AdminCrudListPage
      columns={columns}
      defaultValues={{
        display_order: 0,
        is_visible: true,
      }}
      description="첫 화면의 사진과 표시 순서를 관리합니다. 사진 위의 소개 문구는 홈페이지 편집에서 변경하세요."
      emptyMessage="등록된 홈 슬라이드가 없습니다."
      fields={fields}
      filters={[
        {
          allLabel: '전체 공개 상태',
          column: 'is_visible',
          label: '공개 상태',
          options: [
            { label: '공개', value: 'true' },
            { label: '비공개', value: 'false' },
          ],
        },
      ]}
      info="홈에는 공개한 슬라이드만 표시됩니다. 슬라이드 이미지는 16:9 또는 21:9 비율을 권장합니다."
      order={{ column: 'display_order', ascending: true }}
      searchColumn="title"
      searchPlaceholder="슬라이드 제목 검색"
      table="hero_slides"
      title="홈 슬라이드 관리"
    />
  )
}
