import { useContext, useId, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { UNSAFE_DataRouterContext, useBlocker, useHref, useNavigate } from 'react-router'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import { SiteCopy } from '../site-editor/SiteCopy'
import { losesDraft, type PublicDraft } from './publicFormNavigation'
import './public-form-guard.css'

export function PublicFormGuard({ draft }: { draft: PublicDraft | null }) {
  useUnsavedChangesGuard({ enabled: Boolean(draft) })
  // Preview canvases and standalone renders may use a declarative router.
  const router = useContext(UNSAFE_DataRouterContext)
  return router ? <NavigationGuard draft={draft} /> : null
}

function NavigationGuard({ draft }: { draft: PublicDraft | null }) {
  const blocker = useBlocker(({ nextLocation }) => draft !== null && losesDraft(draft, nextLocation))
  const navigate = useNavigate()
  const base = useHref('/').replace(/\/$/, '')
  const dialog = useRef<HTMLDialogElement>(null)
  const menuTrigger = useRef<HTMLElement | null>(null)
  const titleId = useId()
  const messageId = useId()
  const blocked = blocker.state === 'blocked'

  // The public header uses ordinary anchors. Route those through the same
  // blocker as TransitionLink, preserving browser gestures and external links.
  useLayoutEffect(() => {
    if (!draft) return
    function handleLink(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      const path = event.composedPath()
      const link = path.find(node => node instanceof HTMLAnchorElement)
      if (!(link instanceof HTMLAnchorElement) || !link.href || link.hasAttribute('download') || (link.target && link.target !== '_self')) return
      const header = path.find(node => node instanceof HTMLElement && node.tagName === 'HEADER')
      if (!header && !link.matches('.support-pledge__back')) return
      const url = new URL(link.href)
      if (url.origin !== window.location.origin || !url.pathname.startsWith(base + '/')) return
      event.preventDefault()
      const trigger = header instanceof HTMLElement && path.some(node => node instanceof HTMLElement && node.id === 'home-v4-mobile-menu')
        ? header.querySelector<HTMLElement>('[aria-controls="home-v4-mobile-menu"]') : null
      const target = { pathname: url.pathname.slice(base.length), search: url.search, hash: url.hash }
      menuTrigger.current = draft && losesDraft(draft, target) ? trigger : null
      void navigate(target)
    }
    document.addEventListener('click', handleLink)
    return () => document.removeEventListener('click', handleLink)
  }, [base, draft, navigate])

  useLayoutEffect(() => {
    const node = dialog.current
    if (!node || !blocked) return
    node.showModal()
    return () => {
      node.close()
      if (document.activeElement === document.body) menuTrigger.current?.focus({ preventScroll: true })
      menuTrigger.current = null
    }
  }, [blocked])

  // An in-flight submission can finish while the decision is open.
  useLayoutEffect(() => {
    if (!draft && blocker.state === 'blocked') blocker.reset()
  }, [draft, blocker])

  if (!blocked) return null
  return createPortal(
    <dialog ref={dialog} className="public-form-guard" aria-labelledby={titleId} aria-describedby={messageId}
      onCancel={event => { event.preventDefault(); blocker.reset() }}
    >
      <h2 id={titleId}><SiteCopy page="common" id="common.formLeave.title" fallback="작성을 중단할까요?" /></h2>
      <p id={messageId}><SiteCopy page="common" id="common.formLeave.message" fallback="이 페이지를 나가면 아직 제출하지 않은 내용이 사라집니다." /></p>
      <div>
        <button type="button" onClick={blocker.reset}><SiteCopy page="common" id="common.formLeave.stay" fallback="계속 작성하기" /></button>
        <button type="button" onClick={blocker.proceed}><SiteCopy page="common" id="common.formLeave.leave" fallback="페이지 나가기" /></button>
      </div>
    </dialog>,
    document.body,
  )
}
