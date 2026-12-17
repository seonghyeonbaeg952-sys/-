import { AdminCrudListPage } from '../../components/admin/AdminCrudListPage'
import type { AdminFieldConfig } from '../../components/admin/AdminRecordForm'
import type { AdminTableColumn } from '../../components/admin/AdminTable'
import type { CmsMutationPayload, VideoRow } from '../../types/cms'
import { extractYouTubeId } from '../../utils/youtube'

const columns = [
  { header: '제목', value: 'title' },
  { header: 'YouTube ID', value: 'youtube_id' },
  { header: '순서', value: 'display_order' },
] satisfies Array<AdminTableColumn<VideoRow>>

function preparePayload(payload: CmsMutationPayload) {
  const youtubeUrl =
    typeof payload.youtube_url === 'string' ? payload.youtube_url : ''
  const extractedId = extractYouTubeId(youtubeUrl)

  return {
    ...payload,
    youtube_id:
      extractedId ||
      (typeof payload.youtube_id === 'string' ? payload.youtube_id : null),
  }
}

const fields = [
  { name: 'title', label: '제목', type: 'text', required: true },
  { name: 'youtube_url', label: 'YouTube URL', type: 'url' },
  { name: 'thumbnail_url', label: '영상 썸네일 사진', type: 'image', folder: 'gallery', description: '비워 두면 YouTube의 기본 썸네일을 사용합니다.' },
  {
    name: 'youtube_id',
    label: 'YouTube ID',
    type: 'text',
    description: 'URL 입력 시 저장 과정에서 자동 추출됩니다.',
  },
  { name: 'description', label: '설명', type: 'textarea', rows: 4 },
  { name: 'display_order', label: '표시 순서', type: 'number' },
  { name: 'is_visible', label: '공개 여부', type: 'switch' },
] satisfies Array<AdminFieldConfig<VideoRow>>

export function AdminVideosPage() {

  return (
    <AdminCrudListPage
      columns={columns}
      defaultValues={{ display_order: 0, is_visible: true }}
      description="공연 영상 링크와 공개 여부를 관리합니다."
      emptyMessage="등록된 영상이 없습니다."
      fields={fields}
      order={{ column: 'display_order', ascending: true }}
      preparePayload={preparePayload}
      searchColumn="title"
      searchPlaceholder="영상 제목 검색"
      table="videos"
      title="영상 관리"
    />
  )
}
