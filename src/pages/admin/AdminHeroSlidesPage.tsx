import { AdminCrudListPage } from '../../components/admin/AdminCrudListPage'
import { AdminFormField } from '../../components/admin/AdminFormField'
import { AdminImagePreview } from '../../components/admin/AdminImagePreview'
import type { AdminFieldConfig } from '../../components/admin/AdminRecordForm'
import type { AdminTableColumn } from '../../components/admin/AdminTable'
import { Button } from '../../components/common/Button'
import { getNoticeImageUrl } from '../../lib/noticeResources'
import { getPopupLink } from '../../lib/popupNoticeLink'
import type { CmsMutationPayload, HeroSlideRow } from '../../types/cms'

const applicationHref = '/join?section=contact#application'
const isPoster = (values: Readonly<CmsMutationPayload>) => values.poster_only === true

function validateFields(values: CmsMutationPayload) {
  const errors: Record<string, string> = {}
  if ((isPoster(values) || values.image_url) && !getNoticeImageUrl(values.image_url)) {
    errors.image_url = '슬라이드 이미지를 업로드하거나 올바른 이미지 주소를 입력해 주세요.'
  }
  if (!isPoster(values)) return errors
  if (values.mobile_image_url && !getNoticeImageUrl(values.mobile_image_url)) {
    errors.mobile_image_url = '모바일 포스터 주소를 확인하거나 비워 두세요.'
  }
  if (typeof values.poster_href === 'string' && values.poster_href.trim() && !getPopupLink(values.poster_href)) {
    errors.poster_href = '홈페이지 안의 경로나 올바른 웹 주소를 입력해 주세요.'
  }
  return errors
}

function preparePayload(payload: CmsMutationPayload, row: HeroSlideRow | null) {
  if (isPoster(payload)) return { ...payload, poster_href: getPopupLink(payload.poster_href) }
  // Leave saved poster options intact. Photo-only writes also work before migration.
  const photo = { ...payload }
  delete photo.mobile_image_url
  delete photo.poster_href
  if (!row?.poster_only) delete photo.poster_only
  return photo
}

const fields = [
  { name: 'title', label: '관리용 제목', type: 'text', required: true },
  {
    name: 'poster_only',
    label: '포스터만 표시',
    type: 'switch',
    description: '이 슬라이드에서만 영문 제목, 소개 문구, 버튼과 배경 효과를 숨기고 이미지 전체를 보여 줍니다.',
  },
  {
    name: 'image_url',
    label: '슬라이드 이미지',
    type: 'image',
    folder: 'hero',
    description:
      '포스터를 표시할 때는 기본 이미지가 필요합니다. 가로 이미지를 고른 뒤 ‘선택한 이미지 업로드’를 누르세요.',
  },
  {
    name: 'mobile_image_url',
    label: '모바일 포스터 (선택)',
    type: 'image',
    folder: 'hero/mobile',
    showWhen: isPoster,
    description: '세로형 포스터가 있으면 추가로 업로드하세요. 비워 두면 휴대폰에서도 기본 이미지를 사용합니다.',
  },
  {
    name: 'poster_href',
    label: '포스터 연결 주소 (선택)',
    type: 'custom',
    fullWidth: true,
    showWhen: isPoster,
    renderControl: ({ disabled, error, id, onChange, value }) => (
      <div className="space-y-2">
        <AdminFormField
          description="포스터 전체를 누르면 이 주소로 이동합니다. 연결하지 않으려면 비워 두세요."
          disabled={disabled}
          error={error}
          id={id}
          label="포스터 연결 주소 (선택)"
          name="poster_href"
          onChange={event => onChange(event.currentTarget.value)}
          placeholder="/notices 또는 https://…"
          value={typeof value === 'string' ? value : ''}
        />
        <Button disabled={disabled} onClick={() => onChange(applicationHref)} size="sm" type="button" variant="secondary">
          입단지원서 주소 넣기
        </Button>
      </div>
    ),
  },
  {
    name: 'image_alt',
    label: '이미지 대체 텍스트',
    type: 'text',
    description:
      '사진 속 장면이나 포스터의 주요 내용과 연결 목적을 적으세요. 비워 두면 관리용 제목을 사용합니다.',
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
  { header: '표시 방식', render: row => row.poster_only ? '포스터만 표시' : '사진과 소개 문구' },
  { header: '순서', value: 'display_order' },
] satisfies Array<AdminTableColumn<HeroSlideRow>>

export function AdminHeroSlidesPage() {
  return (
    <AdminCrudListPage
      columns={columns}
      defaultValues={{
        display_order: 0,
        is_visible: true,
        poster_only: false,
      }}
      description="사진과 포스터를 함께 등록할 수 있습니다. 글자가 들어간 이미지에는 ‘포스터만 표시’를 켜세요."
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
      info="홈에는 공개한 슬라이드가 표시 순서에 따라 최대 5개까지 나옵니다. 일반 사진의 공통 문구는 홈페이지 편집에서 변경하세요."
      order={{ column: 'display_order', ascending: true }}
      preparePayload={preparePayload}
      searchColumn="title"
      searchPlaceholder="슬라이드 제목 검색"
      table="hero_slides"
      title="홈 슬라이드 관리"
      validateFields={validateFields}
    />
  )
}
