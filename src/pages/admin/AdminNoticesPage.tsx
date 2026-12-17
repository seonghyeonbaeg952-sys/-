import { useCallback, useMemo, useRef } from 'react'

import { AdminCrudListPage } from '../../components/admin/AdminCrudListPage'
import { AdminImagePreview } from '../../components/admin/AdminImagePreview'
import type { AdminFieldConfig } from '../../components/admin/AdminRecordForm'
import type { AdminTableColumn } from '../../components/admin/AdminTable'
import { NoticeEditor } from '../../components/admin/NoticeEditor'
import { NoticePhotoDrafts } from '../../components/admin/noticeArticleDraft'
import { publicNoticeArticle } from '../../lib/noticeArticle'
import { getSeoulDateString } from '../../lib/publicData'
import { NoticeAttachmentField } from '../../components/admin/NoticeAttachmentField'
import { uploadNoticeAttachment } from '../../lib/noticeAttachmentStorage'
import { getNoticeAttachmentPaths, getNoticeExternalUrl } from '../../lib/noticeResources'
import type { CmsMutationPayload, NoticeRow } from '../../types/cms'

const categoryOptions = [
  { label: '공지사항', value: 'notice' },
  { label: '입단 안내', value: 'join' },
  { label: '공연 안내', value: 'concert' },
  { label: '연습 안내', value: 'rehearsal' },
  { label: '보도자료', value: 'press' },
  { label: '활동소식', value: 'news' },
]

const importantOptions = [
  { label: '중요 공지', value: 'true' },
  { label: '일반 공지', value: 'false' },
]

const fields = [
  {
    name: 'external_url',
    label: '외부 링크',
    type: 'url',
    fullWidth: true,
    placeholder: 'https://example.com',
    description: '공개 공지에서 새 탭으로 열 링크를 입력하세요.',
  },
  {
    name: 'cover_image_url',
    label: '대표 이미지',
    uploadOnSave: true,
    type: 'image',
    folder: 'notices',
  },
] satisfies Array<AdminFieldConfig<NoticeRow>>

const columns = [
  {
    header: '이미지',
    render: (row) => (
      <AdminImagePreview
        alt={`${row.title} 대표 이미지`}
        src={row.cover_image_url}
      />
    ),
  },
  { header: '제목', value: 'title' },
  {
    header: '카테고리',
    render: (row) =>
      categoryOptions.find((option) => option.value === row.category)?.label ??
      row.category,
  },
  {
    header: '중요',
    render: (row) => {
      if (!row.is_important) return '일반'
      const until = publicNoticeArticle(row.content ?? '')?.importantUntil
      if (!until) return '중요'
      return until < getSeoulDateString() ? '일반 · 고정 종료' : '중요 · ' + until + '까지'
    },
  },
  { header: '등록일', value: 'created_at' },
] satisfies Array<AdminTableColumn<NoticeRow>>

export function AdminNoticesPage() {
  const photos = useMemo(() => new NoticePhotoDrafts(), [])
  const staged = useRef(new Map<string, File>())
  const uploaded = useRef(new Set<string>())
  const discardStaged = useCallback(() => {
    staged.current.clear()
    uploaded.current.clear()
    photos.clear()
  }, [photos])
  const fieldsWithAttachments = useMemo<Array<AdminFieldConfig<NoticeRow>>>(() => [
    { name: 'title', label: '제목', type: 'text', required: true },
    { name: 'category', label: '카테고리', type: 'select', options: categoryOptions },
    { name: 'is_important', label: '중요 공지', type: 'switch', description: '목록 상단에 고정할 기간을 설정할 수 있습니다.' },
    { name: 'is_visible', label: '공개 여부', type: 'switch', description: '끄고 저장하면 관리자만 볼 수 있습니다.' },
    {
      name: 'content', label: '내용', type: 'custom', fullWidth: true,
      renderControl: props => <NoticeEditor {...props} photos={photos} />,
    },
    ...fields,
    {
      name: 'attachments',
      label: '첨부 파일',
      type: 'custom',
      fullWidth: true,
      renderControl: ({ value, onChange, ...input }) => <NoticeAttachmentField
        {...input}
        paths={getNoticeAttachmentPaths(value)}
        onChange={onChange}
        onDiscardStaged={discardStaged}
        onStage={(path, file) => { staged.current.set(path, file) }}
        onUnstage={(path) => { staged.current.delete(path) }}
      />,
    },
  ], [discardStaged, photos])

  const preparePayload = async ({ attachments, external_url, ...payload }: CmsMutationPayload, row: NoticeRow | null) => {
    if (typeof payload.content === 'string') {
      payload.content = await photos.prepare(payload.content, Boolean(payload.is_important))
    }
    const paths = getNoticeAttachmentPaths(attachments)
    for (const path of paths) {
      const file = staged.current.get(path)
      if (file && !uploaded.current.has(path)) {
        await uploadNoticeAttachment(path, file)
        uploaded.current.add(path)
      }
    }
    const url = getNoticeExternalUrl(external_url)
    return {
      ...payload,
      ...(url || row?.external_url !== undefined ? { external_url: url } : {}),
      ...(paths.length || row?.attachments !== undefined ? { attachments: paths } : {}),
    }
  }

  return (
    <AdminCrudListPage
      columns={columns}
      defaultValues={{
        category: 'notice',
        is_important: false,
        is_visible: true,
      }}
      description="공지사항, 입단 안내, 보도자료를 작성하고 공개 여부를 관리합니다."
      emptyMessage="등록된 공지사항이 없습니다."
      fields={fieldsWithAttachments}
      filters={[
        {
          allLabel: '전체 카테고리',
          column: 'category',
          label: '카테고리',
          options: categoryOptions,
        },
        {
          allLabel: '전체 중요 상태',
          column: 'is_important',
          label: '중요 공지 설정',
          options: importantOptions,
        },
      ]}
      order={{ column: 'created_at', ascending: false }}
      preparePayload={preparePayload}
      searchColumn="title"
      searchPlaceholder="공지 제목 검색"
      table="notices"
      title="공지사항 관리"
      validateFields={({ content, external_url }) => ({
        content: typeof content === 'string' ? photos.validate(content) : undefined,
        external_url: typeof external_url === 'string' && external_url.trim() && !getNoticeExternalUrl(external_url)
          ? 'http:// 또는 https://로 시작하는 유효한 주소를 입력해 주세요.'
          : undefined,
      })}
    />
  )
}
