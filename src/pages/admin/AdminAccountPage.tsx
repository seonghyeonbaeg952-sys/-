import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router'

import { Button } from '../../components/common/Button'
import { Card } from '../../components/common/Card'
import { useAdminAuth } from '../../hooks/useAdminAuth'
import { MIN_ADMIN_PASSWORD_LENGTH, signOut, updatePassword } from '../../lib/auth'

const passwordFields = [
  { id: 'current-password', label: '현재 비밀번호' },
  { id: 'new-password', label: '새 비밀번호' },
  { id: 'new-password-confirm', label: '새 비밀번호 확인' },
] as const

export function AdminAccountPage() {
  const navigate = useNavigate()
  const adminAuth = useAdminAuth()
  const busy = useRef(false)
  const [pending, setPending] = useState<'change' | 'signOut' | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const userEmail = adminAuth.user?.email ?? adminAuth.profile?.email ?? '관리자'

  const runAction = async (action: 'change' | 'signOut', form: HTMLFormElement) => {
    if (busy.current) return
    busy.current = true
    setPending(action)
    setError(null)
    setMessage(null)

    try {
      if (action === 'signOut') {
        form.reset()
        const result = await signOut()
        if (result.error) setError(result.error)
        else navigate('/admin/login', { replace: true })
        return
      }
      const fields = new FormData(form)
      const result = await updatePassword({
        currentPassword: String(fields.get('current-password') ?? ''),
        password: String(fields.get('new-password') ?? ''),
        confirmation: String(fields.get('new-password-confirm') ?? ''),
      })
      if (result.error) {
        setError(result.error)
        return
      }
      form.reset()
      setMessage('비밀번호가 변경되었습니다. 로그아웃 후 새 비밀번호로 다시 로그인해 주세요.')
    } catch {
      setError(action === 'change'
        ? '변경 결과를 확인하지 못했습니다. 연결 상태를 확인한 후 다시 로그인해 주세요.'
        : '로그아웃 결과를 확인하지 못했습니다. 연결 상태를 확인한 후 다시 시도해 주세요.')
    } finally {
      busy.current = false
      setPending(null)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void runAction('change', event.currentTarget)
  }

  return (
    <div className="space-y-8">
      <section>
        <p className="text-sm font-semibold text-gold-warm">Account</p>
        <h1 className="mt-2 text-3xl font-bold text-navy-deep">계정 설정</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-text-muted">
          현재 로그인한 이메일은
          <span className="mx-1 font-semibold text-navy-deep">{userEmail}</span>
          입니다.
        </p>
      </section>

      <Card className="max-w-2xl p-6 sm:p-8">
        <h2 className="text-xl font-semibold text-navy-deep">비밀번호 변경</h2>
        <p className="mt-3 text-sm leading-6 text-text-muted" id="password-guidance">
          현재 비밀번호를 입력한 뒤 다른 곳에서 쓰지 않은 {MIN_ADMIN_PASSWORD_LENGTH}자 이상의 새 비밀번호를 정해 주세요.
        </p>

        <form className="mt-6 space-y-5" method="post" onSubmit={handleSubmit} aria-busy={pending !== null}>
          {passwordFields.map(({ id, label }) => (
            <div key={id}>
              <label className="text-sm font-semibold text-navy-deep" htmlFor={id}>{label}</label>
              <input
                aria-describedby={error ? 'password-guidance account-error' : 'password-guidance'}
                autoComplete={id === 'current-password' ? 'current-password' : 'new-password'}
                className="mt-2 min-h-12 w-full rounded-button border border-line-default bg-bg-warm-white px-4 text-base text-text-charcoal outline-none transition focus:border-gold-warm focus:ring-2 focus:ring-gold-soft/60"
                id={id}
                name={id}
                minLength={id === 'current-password' ? undefined : MIN_ADMIN_PASSWORD_LENGTH}
                readOnly={pending !== null}
                required
                type="password"
              />
            </div>
          ))}

          {error ? (
            <p className="rounded-button bg-state-error/10 px-4 py-3 text-sm leading-6 text-state-error" id="account-error" role="alert">
              {error}
            </p>
          ) : null}

          {message ? (
            <p className="rounded-button bg-state-success/10 px-4 py-3 text-sm leading-6 text-state-success" role="status">
              {message}
            </p>
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button disabled={pending !== null} type="submit" variant="primary">
              {pending === 'change' ? '변경 중' : '비밀번호 변경'}
            </Button>
            <Button
              disabled={pending !== null}
              onClick={event => {
                if (event.currentTarget.form) void runAction('signOut', event.currentTarget.form)
              }}
              type="button"
              variant="secondary"
            >
              {pending === 'signOut' ? '로그아웃 중' : '로그아웃 후 다시 로그인'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
