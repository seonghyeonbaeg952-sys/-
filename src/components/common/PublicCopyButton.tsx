import { useEffect, useId, useRef, useState } from 'react'
import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import { useSiteEditor } from '../site-editor/useSiteEditor'
import { publicShareUrl, type ShareTarget } from './publicShare'
import './public-copy-button.css'

type CopyProps = (
  | { target: ShareTarget; address?: never }
  | { address: string; target?: never }
) & { compact?: boolean; className?: string }

export function PublicCopyButton({ target, address, compact, className = '' }: CopyProps) {
  const { copy } = useSiteEditor()
  const { language } = useSampleLanguage()
  const label = target
    ? copy('common', 'common.quickCopy.link', '링크 복사')
    : copy('common', 'common.quickCopy.address', '주소 복사')
  const success = copy('common', 'common.quickCopy.copied', '복사 완료')
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const pending = useRef(false)
  const hint = useId()

  useEffect(() => {
    if (!copied) return
    const timeout = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timeout)
  }, [copied])

  useEffect(() => {
    if (!manual) return
    const modal = dialog.current
    modal?.showModal()
    field.current?.select()
    return () => modal?.close()
  }, [manual])

  async function copyValue() {
    if (pending.current) return
    const value = target ? publicShareUrl(target, window.location.origin, language === 'en') : address
    pending.current = true
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      setCopied(false)
      setManual(value)
    } finally {
      pending.current = false
    }
  }

  return (
    <>
      <button type="button" className={`public-copy ${className}`} data-compact={compact || undefined}
        aria-label={label} title={label} onClick={copyValue}>
        <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7">
          {copied ? <path d="M4 12l5 5L20 6" /> : target ? (
            <path d="M10 13.5a4.5 4.5 0 0 0 6.6.3l3.7-3.7a4.5 4.5 0 0 0-6.4-6.4l-2 2M14 10.5a4.5 4.5 0 0 0-6.6-.3l-3.7 3.7a4.5 4.5 0 0 0 6.4 6.4l2-2" />
          ) : (
            <><rect x="8" y="8" width="12" height="13" rx="2" /><path d="M5 16H4V5a2 2 0 0 1 2-2h10v1" /></>
          )}
        </svg>
        {!compact && <span className="public-copy__label">{label}</span>}
        <span className="public-copy__status" role="status">{copied ? success : ''}</span>
      </button>
      {manual && (
        <dialog ref={dialog} className="public-copy-dialog" aria-label={label} aria-describedby={hint}
          onKeyDown={event => event.stopPropagation()}
          onCancel={event => event.stopPropagation()}
          onClose={() => setManual('')}>
          <p id={hint}>{copy('common', 'common.quickCopy.help', '자동으로 복사할 수 없습니다. 아래 내용을 선택해 직접 복사해 주세요.')}</p>
          <input ref={field} readOnly aria-label={label} value={manual} onFocus={event => event.target.select()} />
          <button type="button" onClick={() => dialog.current?.close()}>{copy('common', 'common.quickCopy.close', '닫기')}</button>
        </dialog>
      )}
    </>
  )
}
