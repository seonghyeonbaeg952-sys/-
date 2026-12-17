import type { CmsMutationPayload, CmsValue } from '../types/cms'
import { getPopupLink } from './popupNoticeLink'

function isCalendarDate(value: CmsValue | undefined): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false
  const timestamp = Date.parse(`${value}T00:00:00Z`)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value
}

export function validatePopupNoticeFields(values: CmsMutationPayload) {
  const errors: Partial<Record<'starts_on' | 'ends_on' | 'button_href' | 'button_label', string>> = {}
  for (const [name, label] of [['starts_on', '노출 시작일'], ['ends_on', '노출 종료일']] as const) {
    const value = values[name]
    if (value == null || (typeof value === 'string' && !value.trim())) continue
    if (!isCalendarDate(value)) errors[name] = `${label}을 올바른 날짜로 입력해 주세요.`
  }

  // PostgreSQL DATE boundaries are inclusive and have no timezone conversion.
  if (isCalendarDate(values.starts_on) && isCalendarDate(values.ends_on) && values.starts_on > values.ends_on) {
    errors.ends_on = '노출 종료일은 시작일과 같거나 이후여야 합니다.'
  }
  const href = typeof values.button_href === 'string' ? values.button_href.trim() : ''
  const label = typeof values.button_label === 'string' ? values.button_label.trim() : ''
  if (href && !getPopupLink(values.button_href)) errors.button_href = '홈페이지 안의 경로나 올바른 웹 주소를 입력해 주세요.'
  else if (href && !label) errors.button_label = '링크에 표시할 버튼 문구를 입력해 주세요.'
  else if (!href && label) errors.button_href = '버튼 링크를 입력하거나 버튼 문구를 지워 주세요.'
  return errors
}

type PopupSchedule = { is_visible: boolean; starts_on?: string | null; ends_on?: string | null }

export function popupScheduleStatus(popup: PopupSchedule, today: string) {
  const { starts_on: start, ends_on: end } = popup
  if ((start && !isCalendarDate(start)) || (end && !isCalendarDate(end)) || (start && end && start > end)) return 'invalid'
  if (!popup.is_visible) return 'hidden'
  if (start && start > today) return 'scheduled'
  if (end && end < today) return 'expired'
  return 'active'
}
