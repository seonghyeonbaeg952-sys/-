import { AdminCrudListPage } from '../../components/admin/AdminCrudListPage'
import type { AdminFieldConfig } from '../../components/admin/AdminRecordForm'
import type { AdminTableColumn } from '../../components/admin/AdminTable'
import type { AboutSectionRow, CmsMutationPayload } from '../../types/cms'

const sectionOptions = [
  { value: 'foundation', label: '소개 검색 설명 · 창단 배경' },
  { value: 'education', label: '소개 검색 설명 · 교육' },
  { value: 'activities', label: '소개 검색 설명 · 활동' },
  { value: 'mission', label: '소개 검색 설명 · 지향점' },
  { value: 'spirit_hero', label: '합창단 정신 · 첫 화면' },
  { value: 'spirit_cta', label: '합창단 정신 · 참여 안내' },
]

function validatePayload(payload: CmsMutationPayload, row: AboutSectionRow | null) {
  return sectionOptions.some(option => option.value === payload.section_key)
    || (Boolean(row?.section_key) && payload.section_key === row?.section_key)
    ? null : '문구를 적용할 위치를 목록에서 선택해 주세요.'
}

const fields = [
  {
    name: 'section_key',
    label: '적용 위치',
    type: 'select',
    options: sectionOptions,
    required: true,
    description:
      '합창단 정신 첫 화면에는 본문만, 참여 안내에는 제목과 본문이 쓰입니다. 소개 검색 설명에는 본문만 쓰입니다.',
  },
  {
    name: 'title',
    label: '제목',
    type: 'text',
    placeholder: '관리 목록에서 구분할 제목',
  },
  {
    name: 'content',
    label: '본문',
    type: 'textarea',
    rows: 9,
    required: true,
    placeholder: '선택한 위치에 사용할 문구를 입력하세요.',
  },
  { name: 'display_order', label: '표시 순서', type: 'number' },
  { name: 'is_visible', label: '공개 여부', type: 'switch' },
] satisfies Array<AdminFieldConfig<AboutSectionRow>>

const columns = [
  { header: '적용 위치', render: row => sectionOptions.find(option => option.value === row.section_key)?.label ?? `기존 위치: ${row.section_key}` },
  { header: '제목', value: 'title' },
  {
    header: '본문',
    render: (row) => (
      <span className="line-clamp-2 max-w-xl text-text-muted">
        {row.content}
      </span>
    ),
  },
  { header: '순서', value: 'display_order' },
] satisfies Array<AdminTableColumn<AboutSectionRow>>

export function AdminAboutPage() {
  return (
    <AdminCrudListPage
      columns={columns}
      defaultValues={{
        display_order: 0,
        is_visible: true,
        section_key: 'foundation',
      }}
      description="합창단 정신의 기본 문구와 합창단 소개의 검색 설명을 관리합니다."
      emptyMessage="등록된 소개 섹션이 없습니다."
      fields={fields}
      validatePayload={validatePayload}
      info="합창단 정신은 같은 위치의 첫 번째 공개 글을 사용하며, 홈페이지 편집에서 게시한 문구가 우선합니다. 소개 검색 설명은 ‘기본 정보·연락처’의 소개 페이지 검색 설명이 비어 있을 때만 소개 항목 중 표시 순서가 가장 빠른 공개 글의 본문을 사용합니다."
      order={{ column: 'display_order', ascending: true }}
      searchColumn="title"
      searchPlaceholder="제목 검색"
      table="about_sections"
      title="합창단 소개 관리"
    />
  )
}
