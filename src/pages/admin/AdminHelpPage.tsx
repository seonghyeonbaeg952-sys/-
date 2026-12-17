import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { adminNavigation } from '../../constants/navigation'
import { AdminHelpExample } from './AdminHelpExample'
import { AdminPageTitle } from '../../components/admin/AdminPageTitle'
import { helpTopics, searchHelp, type HelpTopic } from './adminHelp'
import './AdminHelpPage.css'

export function AdminHelpPage() {
  const [params, setParams] = useSearchParams()
  // Keep typing synchronous while the router replaces the search string.
  const [typing, setTyping] = useState<string | null>(null)
  const query = typing ?? params.get('q') ?? ''
  const topic = helpTopics.find(item => item === params.get('topic'))
  const input = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const menu = adminNavigation.find(item => item.href === params.get('menu'))
  const guides = searchHelp(query, topic).filter(guide => !menu || guide.links.some(link => link.href === menu.href))

  function updateQuery(value: string, nextTopic: HelpTopic | null = topic ?? null, nextMenu = menu?.href) {
    const next = new URLSearchParams(params)
    if (value) next.set('q', value)
    else next.delete('q')
    if (nextTopic) next.set('topic', nextTopic)
    else next.delete('topic')
    if (nextMenu) next.set('menu', nextMenu)
    else next.delete('menu')
    setParams(next, { replace: true, preventScrollReset: true })
  }

  function clear(resetTopic = false) {
    setTyping('')
    updateQuery('', resetTopic ? null : topic, resetTopic ? '' : menu?.href)
    input.current?.focus()
  }

  return (
    <div className="admin-help">
      <AdminPageTitle title="도움말" description="작업을 검색하면 단계별 설명과 예시 화면을 볼 수 있습니다." />
      <div className="admin-help__filters">
      <select aria-label="관리 메뉴별 도움말" value={menu?.href ?? ''}
        onChange={event => updateQuery(query, null, event.target.value)}>
        <option value="">모든 관리 메뉴</option>
        {adminNavigation.map(item => <option key={item.href} value={item.href}>{item.label}</option>)}
      </select>
      <div className="admin-help__search" role="search" aria-label="도움말">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
        </svg>
        <input
          aria-label="도움말 검색"
          aria-controls="help-results"
          autoComplete="off"
          enterKeyHint="search"
          onChange={event => {
            const value = event.currentTarget.value
            setTyping(value)
            updateQuery(value)
          }}
          onBlur={() => setTyping(null)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Escape' && query) {
              event.preventDefault()
              clear()
            }
            if (event.key === 'Enter') {
              const first = results.current?.querySelector('details')
              if (!first) return
              event.preventDefault()
              first.open = true
              first.querySelector('summary')?.focus()
              first.scrollIntoView({ block: 'nearest' })
            }
          }}
          placeholder="사진 업로드, 공지 작성, PDF 첨부"
          ref={input}
          type="search"
          value={query}
        />
        {query && <button type="button" onClick={() => clear()} aria-label="검색어 지우기">지우기</button>}
      </div>
      </div>
      <div className="admin-help__controls">
        <select className="admin-help__topic" aria-label="도움말 주제" value={topic ?? ''}
          onChange={e => updateQuery(query, helpTopics.find(item => item === e.target.value) ?? null)}>
          <option value="">모든 주제</option>
          {helpTopics.map(item => <option key={item} value={item}>{item}</option>)}
        </select>
        <div role="group" aria-label="도움말 주제">
          <button aria-pressed={!topic} onClick={() => updateQuery(query, null)} type="button">전체</button>
          {helpTopics.map(item => (
            <button key={item} aria-pressed={topic === item} onClick={() => updateQuery(query, item)} type="button">{item}</button>
          ))}
        </div>
        <p role="status" aria-atomic="true">{query.trim() ? '검색 결과' : '도움말'} {guides.length}개</p>
      </div>
      <div ref={results} id="help-results">
        {guides.length ? guides.map(({ id, title, description, steps, links, example, topic: category }, index) => (
          <details
            className="admin-help__guide"
            key={id}
            open={Boolean(query.trim() || menu) && index === 0}
          >
            <summary>
              <span>{category}</span>
              <span className="admin-help__summary">
                <strong>{title}</strong>
                <span>{description}</span>
              </span>
            </summary>
            <div className="admin-help__body">
              <div className="admin-help__walkthrough">
              <ol>
                {steps.map(step => <li key={step}>{step}</li>)}
              </ol>
              {example && <AdminHelpExample title={title} example={example} />}
              </div>
              {links.length > 0 && <div className="admin-help__links">
                {links.map(({ href, label }) => (
                  <Link key={href} to={href}>{label}<span aria-hidden="true">→</span></Link>
                ))}
              </div>}
            </div>
          </details>
        )) : (
          <div className="admin-help__empty">
            <h2>조건에 맞는 도움말이 없습니다.</h2>
            <p>‘사진’, ‘첨부’처럼 짧은 단어로 검색하거나 다른 주제를 선택하세요.</p>
            <button type="button" onClick={() => clear(true)}>검색·주제 초기화</button>
          </div>
        )}
      </div>
    </div>
  )
}
