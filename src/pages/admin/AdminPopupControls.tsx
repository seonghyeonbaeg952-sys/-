import { AdminFormField } from '../../components/admin/AdminFormField'
import type { AdminFieldConfig } from '../../components/admin/AdminRecordForm'
import { AdminSelect } from '../../components/admin/AdminSelect'
import { AdminSwitch } from '../../components/admin/AdminSwitch'
import { stagedImagePreview } from '../../components/admin/StagedImageFieldPreview'
import { Button } from '../../components/common/Button'
import { PopupNoticePanel } from '../../components/home/PopupNoticePanel'
import { getNoticeExcerpt, noticePreviewText } from '../../components/notices/noticeViewModel'
import { useNoticesData } from '../../hooks/usePublicData'
import { popupScheduleStatus } from '../../lib/popupNoticeDates'
import { getSeoulDateString } from '../../lib/publicData'
import type { CmsValue, PopupNoticeRow } from '../../types/cms'
import type { Notice } from '../../types/content'

type FieldProps = Parameters<NonNullable<AdminFieldConfig<PopupNoticeRow>['renderControl']>>[0]
const text = (value: CmsValue | undefined) => typeof value === 'string' ? value : ''
const noticePath = (notice: Notice) => `/notices/${encodeURIComponent(notice.id)}`
const excerpt = (notice: Notice) => getNoticeExcerpt(noticePreviewText(notice, ''))

export function PopupNoticeLinkField({ id, disabled, value, values, error, onChange, onChangeFields }: FieldProps) {
  const { data, isLoading, error: loadError, refetch } = useNoticesData()
  const notices = isLoading || loadError ? [] : data.filter(notice => notice.is_visible)
  const href = text(value)
  const linked = notices.find(notice => noticePath(notice) === href.trim())
  const selectNotice = (nextHref: string) => {
    const next = notices.find(notice => noticePath(notice) === nextHref)
    if (!next) {
      onChangeFields({
        button_href: '',
        ...(values.button_label === '공지사항 보기' && { button_label: '' }),
      })
      return
    }
    // Replacing the destination must not replace independently edited copy.
    const title = text(values.title)
    const content = text(values.content)
    onChangeFields({
      button_href: noticePath(next),
      ...(!text(values.button_label).trim() && { button_label: '공지사항 보기' }),
      ...((!title.trim() || title === linked?.title) && { title: next.title }),
      ...((!content.trim() || (linked && content === excerpt(linked))) && { content: excerpt(next) }),
    })
  }

  return (
    <div className="min-w-0 space-y-4">
      {isLoading ? <p role="status">공개 공지사항을 불러오는 중입니다.</p> : loadError ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-state-error" role="alert">공지 목록을 불러오지 못했습니다. 링크는 직접 입력할 수 있습니다.</p>
          <Button disabled={disabled} onClick={refetch} size="sm" variant="secondary">다시 불러오기</Button>
        </div>
      ) : notices.length ? (
        <AdminSelect
          id={`${id}-notice`}
          label="공개 공지사항 연결"
          description="공지를 선택하면 링크와 빈칸을 채웁니다. 가져온 제목과 요약은 원문이 바뀌어도 유지됩니다."
          disabled={disabled}
          options={[
            { value: '', label: '직접 작성' },
            ...notices.map(notice => ({
              value: noticePath(notice),
              label: [notice.created_at.slice(0, 10), notice.title].filter(Boolean).join(' · '),
            })),
          ]}
          value={linked ? noticePath(linked) : ''}
          onChange={event => selectNotice(event.currentTarget.value)}
        />
      ) : <p className="text-sm text-text-muted">연결할 공개 공지가 없습니다. 아래에서 직접 작성할 수 있습니다.</p>}
      <AdminFormField
        id={id}
        label="버튼 링크"
        name="button_href"
        placeholder="/notices 또는 https://…"
        value={href}
        error={error}
        disabled={disabled}
        onChange={event => onChange(event.currentTarget.value)}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 text-sm text-text-muted [overflow-wrap:anywhere]" role="status">
          {linked && `연결된 공지 · ${linked.title}`}
        </p>
        <Button
          disabled={disabled}
          onClick={event => {
            const target = event.currentTarget.closest('form')?.querySelector<HTMLElement>('[data-popup-preview]')
            target?.focus({ preventScroll: true })
            target?.scrollIntoView({ block: 'start' })
          }}
          size="sm"
          variant="secondary"
        >미리보기로 이동</Button>
      </div>
      {!linked && !isLoading && !loadError && /^\/notices\/[^/?#]+$/.test(href) && (
        <p className="text-sm text-state-error" role="status">현재 공개 목록에서 찾을 수 없는 공지입니다. 공개 여부와 주소를 확인해 주세요.</p>
      )}
    </div>
  )
}

const statusLabels = {
  active: '노출 대상', scheduled: '공개 예정', expired: '기간 종료', hidden: '비공개', invalid: '기간 확인 필요',
}

export function PopupSchedule({ schedule }: {
  schedule: Pick<PopupNoticeRow, 'starts_on' | 'ends_on' | 'is_visible'>
}) {
  const status = popupScheduleStatus(schedule, getSeoulDateString())
  const { starts_on: start, ends_on: end } = schedule
  const period = start || end
    ? start === end ? start : `${start || '시작 제한 없음'} ~ ${end || '종료 제한 없음'}`
    : '기간 제한 없음'
  return (
    <div className="text-sm leading-6">
      <strong className={status === 'active' ? 'text-gold-ink' : 'text-navy-deep'}>{statusLabels[status]}</strong>
      <p className="text-text-muted">{period}</p>
    </div>
  )
}

export function PopupPreviewField({ disabled, id, onChange, values }: FieldProps) {
  const schedule = {
    is_visible: Boolean(values.is_visible),
    starts_on: text(values.starts_on),
    ends_on: text(values.ends_on),
  }
  return (
    <div className="min-w-0 space-y-4">
      <AdminSwitch
        checked={schedule.is_visible}
        disabled={disabled}
        id={id}
        label="공개 여부"
        name="is_visible"
        onChange={onChange}
      />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-navy-deep" id={`${id}-preview`}>홈 팝업 미리보기</h3>
          <p className="mt-1 text-xs text-text-muted">한국 시간 기준입니다. 미리보기 버튼은 동작하지 않습니다.</p>
        </div>
        <PopupSchedule schedule={schedule} />
      </div>
      <div
        aria-labelledby={`${id}-preview`}
        className="mx-auto max-w-[22rem] scroll-mt-4 overflow-hidden rounded-button border border-line-default"
        data-popup-preview
        role="group"
        tabIndex={-1}
      >
        <PopupNoticePanel stagedImage={stagedImagePreview(text(values.image_url))} popup={{
          title: text(values.title) || '팝업 제목',
          content: text(values.content),
          image_url: text(values.image_url),
          image_alt: text(values.image_alt),
          button_href: text(values.button_href),
          button_label: text(values.button_label),
        }} />
      </div>
    </div>
  )
}
