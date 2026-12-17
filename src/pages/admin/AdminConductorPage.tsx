import { AdminPageTitle } from '../../components/admin/AdminPageTitle'
import { AdminSingleRecordSection } from '../../components/admin/AdminSingleRecordSection'
import type { AdminFieldConfig } from '../../components/admin/AdminRecordForm'
import type { PersonProfileRow } from '../../types/cms'

const fields = [
  { name: 'name', label: '이름', type: 'text', required: true },
  { name: 'role', label: '역할', type: 'text' },
  {
    name: 'photo_url',
    label: '프로필 사진',
    type: 'image',
    folder: 'conductor',
    description:
      '업로드한 public URL이 사진 필드에 저장됩니다. 외부 URL도 사용할 수 있습니다.',
  },
  {
    name: 'profile_image_alt',
    label: '프로필 사진 대체 텍스트',
    type: 'text',
    description: '예: 지휘자 홍길동 프로필 사진',
  },
  {
    name: 'description',
    label: '짧은 소개',
    type: 'textarea',
    rows: 3,
    description: 'Profile 본문이 비어 있을 때만 이 소개가 표시됩니다.',
  },
  {
    name: 'profile_summary',
    label: 'Profile 본문',
    type: 'textarea',
    rows: 7,
    description: '지휘자 소개에 우선 표시할 약력을 입력하세요. 문단은 빈 줄로 나누세요.',
  },
  {
    name: 'bio',
    label: '약력',
    type: 'textarea',
    rows: 7,
    description: 'Profile 본문과 짧은 소개가 모두 비어 있으면 이 글을 표시합니다. 직책 목록 형식이면 현재 역할이 비어 있을 때 그 자리에 표시합니다.',
  },
  {
    name: 'current_roles',
    label: '현재 역할',
    type: 'textarea',
    rows: 4,
    description: '한 줄에 하나씩 입력합니다.',
  },
  {
    name: 'activity_images',
    label: '활동 사진',
    type: 'textarea',
    rows: 5,
    description:
      '‘이미지 URL | 대체 텍스트 | 캡션’ 순서로 입력하세요. 첫 번째 사진만 표시되며 캡션은 화면 낭독기로 읽을 수 있습니다.',
  },
  { name: 'is_visible', label: '공개 여부', type: 'switch' },
] satisfies Array<AdminFieldConfig<PersonProfileRow>>

export function AdminConductorPage() {
  return (
    <div className="space-y-6">
      <AdminPageTitle
        description="지휘자의 프로필, 현재 역할과 사진을 관리합니다."
        title="지휘자 관리"
      />
      <AdminSingleRecordSection
        defaultValues={{
          is_visible: true,
          role: '지휘자',
        }}
        fields={fields}
        englishResource="conductor"
        table="conductor"
        title="지휘자 프로필"
      />
    </div>
  )
}
