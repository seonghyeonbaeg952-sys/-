import { useEffect, useState } from 'react'

import { getSupabaseClientSafe } from '../../lib/auth'
import { Card } from '../common/Card'

type SmsNotificationStatus = {
  enabled: boolean
  schedule_active?: boolean | null
  pending_count: number
  last_accepted_at: string | null
  needs_review_count: number
}

const seoulDateTime = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Seoul',
})

function isStatus(value: unknown): value is SmsNotificationStatus {
  if (!value || typeof value !== 'object') return false

  const status = value as Partial<SmsNotificationStatus>
  return typeof status.enabled === 'boolean'
    && (status.schedule_active === undefined || status.schedule_active === null || typeof status.schedule_active === 'boolean')
    && typeof status.pending_count === 'number'
    && Number.isSafeInteger(status.pending_count) && status.pending_count >= 0
    && typeof status.needs_review_count === 'number'
    && Number.isSafeInteger(status.needs_review_count) && status.needs_review_count >= 0
    && (status.last_accepted_at === null || (
      typeof status.last_accepted_at === 'string' && Number.isFinite(Date.parse(status.last_accepted_at))
    ))
}

function getScheduleLabel({ enabled, schedule_active }: SmsNotificationStatus) {
  if (!enabled) return '설정 필요'
  if (schedule_active === true) return '자동 발송 켜짐'
  if (schedule_active === false) return '자동 발송 일시 중지'
  if (schedule_active === null) return '자동 발송 일정 확인 필요'
  return '자동 발송 상태 확인 필요'
}

async function loadStatus(): Promise<SmsNotificationStatus | null> {
  const { data: client } = getSupabaseClientSafe()
  if (!client) return null

  try {
    const { data, error } = await client.rpc('admin_get_sms_notification_status')
    return !error && isStatus(data) ? data : null
  } catch {
    return null
  }
}

export function AdminSmsNotificationStatus({ refreshToken }: { refreshToken: number }) {
  const [snapshot, setSnapshot] = useState<{ refreshToken: number; status: SmsNotificationStatus | null } | null>(null)

  useEffect(() => {
    let active = true
    void loadStatus().then(status => {
      if (active) setSnapshot({ refreshToken, status })
    })
    return () => { active = false }
  }, [refreshToken])

  const isLoading = snapshot?.refreshToken !== refreshToken
  const status = isLoading ? null : snapshot.status

  return (
    <section aria-labelledby="admin-sms-notification-title">
      <Card className="p-5">
        <h2 className="font-semibold text-navy-deep" id="admin-sms-notification-title">문자 알림</h2>
        <p className="mt-2 text-sm leading-6 text-text-muted">
          새 입단 신청과 문의 소식을 문자로 알립니다. 자세한 접수 내용은 접수함에서 확인할 수 있습니다.
        </p>
        <div className="mt-4" role="status">
          {isLoading ? <p className="text-sm text-text-muted">문자 알림 상태를 확인하고 있습니다.</p> : null}
          {!isLoading && !status ? <p className="text-sm text-text-muted">문자 알림 설정을 확인할 수 없습니다.</p> : null}
          {status ? (
            <>
              <p className="text-sm font-semibold text-navy-deep">{getScheduleLabel(status)}</p>
              {status.enabled && status.schedule_active === false ? (
                <p className="mt-1 text-sm text-text-muted">새 접수는 저장되며 문자 알림은 발송 대기 상태로 남습니다.</p>
              ) : null}
              <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-3 text-sm">
                <div>
                  <dt className="text-text-muted">발송 대기</dt>
                  <dd className="mt-1 font-semibold text-navy-deep">{status.pending_count.toLocaleString('ko-KR')}건</dd>
                </div>
                <div>
                  <dt className="text-text-muted">확인 필요</dt>
                  <dd className="mt-1 font-semibold text-navy-deep">{status.needs_review_count.toLocaleString('ko-KR')}건</dd>
                </div>
                <div>
                  <dt className="text-text-muted">솔라피 최근 접수</dt>
                  <dd className="mt-1 font-semibold text-navy-deep">
                    {status.last_accepted_at ? (
                      <time dateTime={status.last_accepted_at}>{seoulDateTime.format(new Date(status.last_accepted_at))}</time>
                    ) : '기록 없음'}
                  </dd>
                </div>
              </dl>
              <p className="mt-3 text-xs text-text-muted">휴대폰 전달 결과는 솔라피 발송 내역에서 확인할 수 있습니다.</p>
            </>
          ) : null}
        </div>
      </Card>
    </section>
  )
}
