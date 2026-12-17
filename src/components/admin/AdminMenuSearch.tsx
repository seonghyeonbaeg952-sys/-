import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { AdminModal } from './AdminModal'
import { adminHelpHref, searchAdminMenus } from './adminMenuSearchModel'
import './admin-menu-search.css'

export function AdminMenuSearch({ disabled }: { disabled: boolean }) {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLUListElement>(null)
  const help = adminHelpHref(query)
  const matches = open ? searchAdminMenus(query) : []

  useEffect(() => {
    if (disabled || open) return
    function openShortcut(event: globalThis.KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey || event.shiftKey) return
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.matches('input, textarea, select'))) return
      event.preventDefault()
      setOpen(true)
    }
    document.addEventListener('keydown', openShortcut)
    return () => document.removeEventListener('keydown', openShortcut)
  }, [disabled, open])

  function close() {
    setOpen(false)
    setQuery('')
  }

  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0) close()
  }

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing) {
      event.stopPropagation()
      return
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const links = Array.from(results.current?.querySelectorAll('a') ?? [])
    const active = document.activeElement
    if (event.key === 'Enter' && active === input.current) {
      event.preventDefault()
      if (query.trim()) links[0]?.click()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const index = links.findIndex(link => link === active)
    const next = event.key === 'ArrowDown' ? index + 1 : index < 0 ? links.length - 1 : index - 1
    const destination = links[next] ?? input.current
    destination?.focus()
  }

  return (
    <>
      <button
        className="admin-menu-search-trigger"
        type="button"
        aria-haspopup="dialog"
        aria-label="메뉴 검색"
        aria-keyshortcuts="Control+k Meta+k"
        title="메뉴 검색 (Ctrl + K 또는 ⌘ + K)"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="10" cy="10" r="7" />
          <path d="m15 15 6 6" />
        </svg>
        <span>메뉴 검색</span>
        <kbd aria-hidden="true">Ctrl / ⌘ K</kbd>
      </button>
      <AdminModal isOpen={open} onClose={close} title="메뉴 검색">
        <div className="admin-menu-search" onKeyDown={moveFocus}>
          <div className="admin-menu-search__control">
            <input
              aria-label="메뉴명 또는 업무 검색"
              aria-describedby="admin-menu-search-hint"
              aria-controls="admin-menu-search-results"
              autoComplete="off"
              maxLength={100}
              onChange={event => {
                setQuery(event.target.value)
                if (results.current) results.current.scrollTop = 0
              }}
              placeholder="사진, 팝업, 공지 작성…"
              ref={input}
              type="search"
              value={query}
            />
            {query && <button type="button" onClick={() => { setQuery(''); input.current?.focus() }}>지우기</button>}
          </div>
          <div className="admin-menu-search__meta">
            <p role="status">{matches.length ? `메뉴 ${matches.length}개` : '일치하는 메뉴가 없습니다.'}</p>
            <p id="admin-menu-search-hint">↑ ↓ 이동 · Enter 열기 · Esc 닫기</p>
          </div>
          <ul id="admin-menu-search-results" ref={results} aria-label="메뉴 검색 결과">
            {matches.map(item => (
              <li key={item.href}>
                <Link aria-current={pathname === item.href ? 'page' : undefined} to={item.href === '/admin/help' ? help : item.href} onClick={follow}>
                  <span>{item.label}</span>
                  <small>{pathname === item.href ? '현재 메뉴' : item.group}</small>
                </Link>
              </li>
            ))}
            {!matches.some(item => item.href === '/admin/help') && (
              <li>
                <Link className="admin-menu-search__help" to={help} onClick={follow}>
                  <span>{query.trim() ? `‘${query.trim()}’ 도움말에서 찾기` : '관리자 도움말 보기'}</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </li>
            )}
          </ul>
        </div>
      </AdminModal>
    </>
  )
}
