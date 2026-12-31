import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'

import { usePublicNavigation } from '../../site-editor/usePublicNavigation'
import { useSiteEditor } from '../../site-editor/useSiteEditor'
import { FormattedCopy } from '../../site-editor/FormattedCopy'
import { SampleLanguageSwitch } from '../../../features/sample-language/SampleLanguageSwitch'
import { useSampleLanguage } from '../../../features/sample-language/useSampleLanguage'
import { HomeV4SampleMegaMenu } from './HomeV4SampleMegaMenu'
import { HomeV4SampleMobileMenu } from './HomeV4SampleMobileMenu'
import { HomeV4SampleImage } from './HomeV4SampleImage'
import './HomeV4SampleHeader.css'

const DESKTOP_MENU_ID = 'home-v4-desktop-mega-menu'
const MOBILE_MENU_ID = 'home-v4-mobile-menu'
// Keep the navigation state in sync with the header's CSS, including tablet rotation.
const COMPACT_MENU_QUERY = '(max-width: 1365px), (any-pointer: coarse), (min-width: 1366px) and (max-width: 1600px) and (max-aspect-ratio: 3/2)'

type HomeV4SampleHeaderProps = {
  mode?: 'production' | 'sample'
  overFilm?: boolean
  transparentAtTop?: boolean
}

export function HomeV4SampleHeader({
  mode = 'sample',
  overFilm = false,
  transparentAtTop = true,
}: HomeV4SampleHeaderProps) {
  const { copy: copyText } = useSiteEditor()
  const { href: sampleHref, enabled, language } = useSampleLanguage()
  const isEnglish = enabled && language === 'en'
  const location = useLocation()
  const publicNavigation = usePublicNavigation()
  const { copy } = useSiteEditor()
  const routePrefix = mode === 'sample' ? '/sample' : ''
  const homeHref = sampleHref(mode === 'sample' ? '/sample/home-v4' : '/')
  const joinApplicationHref = sampleHref(`${routePrefix}/join?section=contact#application`)
  const currentPathname =
    mode === 'sample'
      ? location.pathname.replace(/^\/sample(?=\/|$)/, '') || '/'
      : location.pathname
  const isHomeActive =
    currentPathname === '/' || currentPathname === '/home-v4'
  const [isScrolled, setIsScrolled] = useState(() => window.scrollY > 12)
  const [activeDesktopMenuHref, setActiveDesktopMenuHref] = useState<
    string | null
  >(null)
  const [desktopMenuPinned, setDesktopMenuPinned] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const headerRef = useRef<HTMLElement>(null)
  const desktopTriggerRef = useRef<HTMLButtonElement>(null)
  const restoringDesktopFocusRef = useRef(false)
  const mobileTriggerRef = useRef<HTMLButtonElement>(null)
  const previousBodyOverflowRef = useRef<string | null>(null)
  const desktopCloseTimerRef = useRef<number | null>(null)
  const desktopMenuOpen = activeDesktopMenuHref !== null
  const desktopMenuItem =
    publicNavigation.find((item) => item.href === activeDesktopMenuHref) ?? null
  const isTransparent =
    transparentAtTop && (!isScrolled || overFilm) && !desktopMenuOpen && !mobileMenuOpen

  const cancelDesktopClose = useCallback(() => {
    if (desktopCloseTimerRef.current === null) {
      return
    }

    window.clearTimeout(desktopCloseTimerRef.current)
    desktopCloseTimerRef.current = null
  }, [])

  const closeDesktopMenu = useCallback((restoreFocus = true) => {
    cancelDesktopClose()
    setActiveDesktopMenuHref(null)
    setDesktopMenuPinned(false)
    if (restoreFocus) {
      const trigger = desktopTriggerRef.current
      window.requestAnimationFrame(() => {
        if (!trigger?.isConnected) return
        restoringDesktopFocusRef.current = true
        trigger.focus({ preventScroll: true })
        restoringDesktopFocusRef.current = false
      })
    }
  }, [cancelDesktopClose])

  const openDesktopMenu = useCallback((href: string) => {
    cancelDesktopClose()
    setActiveDesktopMenuHref(href)
  }, [cancelDesktopClose])

  const scheduleDesktopClose = useCallback(() => {
    if (!desktopMenuOpen || desktopMenuPinned) {
      return
    }

    cancelDesktopClose()
    desktopCloseTimerRef.current = window.setTimeout(() => {
      setActiveDesktopMenuHref(null)
      desktopCloseTimerRef.current = null
    }, 160)
  }, [cancelDesktopClose, desktopMenuOpen, desktopMenuPinned])

  const closeMobileMenu = useCallback((restoreFocus = true) => {
    setMobileMenuOpen(false)
    if (restoreFocus) {
      mobileTriggerRef.current?.focus()
    }
  }, [])

  useEffect(() => {
    if (!desktopMenuOpen && !mobileMenuOpen) {
      return
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      const header = headerRef.current
      if (!header || event.defaultPrevented) return
      if (mobileMenuOpen) {
        // A portal or a native confirmation dialog owns its own keyboard events.
        if (!(event.target instanceof Node) || !header.contains(event.target)) return
        if (event.key === 'Tab') {
          const controls = Array.from(header.querySelectorAll<HTMLElement>('a[href], button:enabled'))
            .filter((control) => control.tabIndex >= 0 && !control.closest('[inert]') && control.getClientRects().length)
          const first = controls[0]
          const last = controls.at(-1)
          if (first && last && event.target === (event.shiftKey ? first : last)) {
            event.preventDefault()
            const destination = event.shiftKey ? last : first
            destination.focus()
          }
          return
        }
        if (header.querySelector('.sample-language-switch__options')) return
      }
      if (event.key !== 'Escape') {
        return
      }

      event.preventDefault()
      if (mobileMenuOpen) {
        closeMobileMenu()
      } else {
        closeDesktopMenu()
      }
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (headerRef.current?.contains(event.target as Node)) {
        return
      }

      if (desktopMenuOpen) {
        closeDesktopMenu(false)
      }
      if (mobileMenuOpen) {
        closeMobileMenu()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('pointerdown', handlePointerDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [
    closeDesktopMenu,
    closeMobileMenu,
    desktopMenuOpen,
    mobileMenuOpen,
  ])

  useEffect(
    () => () => {
      cancelDesktopClose()
    },
    [cancelDesktopClose],
  )

  useEffect(() => {
    const updateScrolled = () => setIsScrolled(window.scrollY > 12)

    updateScrolled()
    window.addEventListener('scroll', updateScrolled, { passive: true })

    return () => window.removeEventListener('scroll', updateScrolled)
  }, [])

  useEffect(() => {
    if (!mobileMenuOpen) {
      return
    }

    const header = headerRef.current
    const trigger = mobileTriggerRef.current
    const menu = header?.querySelector<HTMLElement>(`#${MOBILE_MENU_ID}`)
    if (!header || !menu) return
    previousBodyOverflowRef.current = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const background = Array.from(header.parentElement?.children ?? []).filter(
      (node): node is HTMLElement => node instanceof HTMLElement && !node.inert &&
        node.matches('main, footer, a[href="#main-content"]'),
    )
    background.forEach((node) => { node.inert = true })
    const frame = window.requestAnimationFrame(() => {
      const target = menu.querySelector<HTMLAnchorElement>('a[aria-current="page"]') ?? menu.querySelector('a')
      if (!target || document.querySelector('dialog[open], [aria-modal="true"]')) return
      target.focus({ preventScroll: true })
      const group = target.closest<HTMLElement>('.home-v4-mobile-menu__section')
      const visibleTarget = group && group.offsetHeight <= menu.clientHeight ? group : target
      visibleTarget.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    })

    return () => {
      window.cancelAnimationFrame(frame)
      background.forEach((node) => { node.inert = false })
      document.body.style.overflow = previousBodyOverflowRef.current ?? ''
      previousBodyOverflowRef.current = null
      // A cancelled departure can leave focus on the body after its link unmounts.
      if (document.activeElement === document.body && trigger?.isConnected) {
        trigger.focus({ preventScroll: true })
      }
    }
  }, [mobileMenuOpen])

  useEffect(() => {
    const mediaQuery = window.matchMedia(COMPACT_MENU_QUERY)
    let compact = mediaQuery.matches
    const handleViewportChange = (event: MediaQueryListEvent) => {
      if (compact === event.matches) return
      compact = event.matches
      if (compact) closeDesktopMenu(false)
      else closeMobileMenu(false)
    }

    mediaQuery.addEventListener('change', handleViewportChange)
    return () => mediaQuery.removeEventListener('change', handleViewportChange)
  }, [closeDesktopMenu, closeMobileMenu])

  const toggleDesktopMenu = (href: string) => {
    cancelDesktopClose()

    if (desktopMenuPinned && activeDesktopMenuHref === href) {
      closeDesktopMenu()
      return
    }

    setActiveDesktopMenuHref(href)
    setDesktopMenuPinned(true)
  }

  const toggleMobileMenu = () => {
    setMobileMenuOpen((open) => !open)
  }

  return (
    <header
      className="home-v4-sample-header"
      data-desktop-menu-open={desktopMenuOpen}
      data-desktop-menu-pinned={desktopMenuPinned}
      data-mobile-menu-open={mobileMenuOpen}
      data-transparent={isTransparent}
        data-at-top={!isScrolled && !desktopMenuOpen && !mobileMenuOpen || undefined}
      data-over-film={overFilm || undefined}
      onBlur={(event) => {
        if (!desktopMenuOpen) return
        const nextFocus = event.relatedTarget

        if (
          !desktopMenuPinned &&
          (!(nextFocus instanceof Node) ||
            !event.currentTarget.contains(nextFocus))
        ) {
          closeDesktopMenu(false)
        }
      }}
      onMouseEnter={cancelDesktopClose}
      onMouseLeave={scheduleDesktopClose}
      ref={headerRef}
    >
      <div className="home-v4-sample-header__bar max-w-content">
        <a
          aria-label={copyText("common", "common.fixed.HomeV4SampleHeader.e7dd59dd7c", "서울모테트청소년합창단 홈")}
          className="home-v4-brand"
          href={homeHref}
          onClick={() => { if (mobileMenuOpen) closeMobileMenu() }}
        >
          <HomeV4SampleImage
            alt={copyText("common", "common.fixed.HomeV4SampleHeader.9bb6e639c7", "서울모테트청소년합창단")}
            className="home-v4-brand__logo"
            fallbackLabel={copyText("common", "common.fixed.HomeV4SampleHeader.9bb6e639c7", "서울모테트청소년합창단")}
            src="/images/brand/smyc-logo-transparent.png"
          />
          <HomeV4SampleImage
            alt={copyText("common", "common.fixed.HomeV4SampleHeader.9bb6e639c7", "서울모테트청소년합창단")}
            className="home-v4-brand__symbol"
            fallbackLabel={copyText("common", "common.fixed.HomeV4SampleHeader.d9399485e9", "SMYC")}
            src="/images/brand/smyc-symbol-vector.svg"
          />
          <span className="home-v4-brand__mobile-name">{copyText("common", "common.fixed.HomeV4SampleHeader.9bb6e639c7", "서울모테트청소년합창단")}</span>
        </a>

        <nav aria-label={copyText("common", "common.fixed.HomeV4SampleHeader.f00fbf9861", "주요 메뉴")} className="home-v4-desktop-nav">
          <a
            aria-current={isHomeActive ? 'page' : undefined}
            className={[
              'home-v4-desktop-nav__link',
              isHomeActive ? 'is-active' : '',
            ].join(' ')}
            href={homeHref}
          >{copyText("common", "common.fixed.HomeV4SampleHeader.034999faab", "홈")}</a>
          {publicNavigation.slice(1).map((item) => {
            const isOpen = activeDesktopMenuHref === item.href
            const isActive =
              currentPathname === item.href ||
              currentPathname.startsWith(`${item.href}/`)
            const isOptional =
              item.href === '/gallery' || item.href === '/contact'

            return (
              <div
                className="home-v4-desktop-nav__item"
                data-open={isOpen}
                key={item.href}
                onMouseEnter={(event) => {
                  if (!desktopMenuPinned) {
                    desktopTriggerRef.current = event.currentTarget.querySelector('button')
                    openDesktopMenu(item.href)
                  }
                }}
              >
                <a
                  aria-current={isActive ? 'page' : undefined}
                  className={[
                    'home-v4-desktop-nav__link',
                    isOptional ? 'home-v4-desktop-nav__link--optional' : '',
                    isActive ? 'is-active' : '',
                  ].join(' ')}
                  href={sampleHref(`${routePrefix}${item.href}`)}
                  onClick={() => closeDesktopMenu(false)}
                >
                  <span><FormattedCopy page="common" id={item.copyKey} text={item.label}>{item.label}</FormattedCopy></span>
                </a>
                <button
                  aria-controls={DESKTOP_MENU_ID}
                  aria-expanded={isOpen}
                  aria-label={isEnglish ? `${item.label} submenu` : `${item.label} 하위 메뉴`}
                  className="home-v4-desktop-nav__toggle"
                  onClick={(event) => {
                    desktopTriggerRef.current = event.currentTarget
                    toggleDesktopMenu(item.href)
                  }}
                  onFocus={(event) => {
                    if (!desktopMenuPinned && !restoringDesktopFocusRef.current) {
                      desktopTriggerRef.current = event.currentTarget
                      openDesktopMenu(item.href)
                    }
                  }}
                  type="button"
                >
                  <span aria-hidden="true" />
                </button>
              </div>
            )
          })}
        </nav>

        <a
          className="home-v4-sample-header__cta"
          href={joinApplicationHref}
          onClick={() => closeDesktopMenu(false)}
        >
          <FormattedCopy page="common" id="common.header.apply" text={copy('common', 'common.header.apply', '입단신청')}>{copy('common', 'common.header.apply', '입단신청')}</FormattedCopy>
        </a>

        <button
          aria-controls={MOBILE_MENU_ID}
          aria-expanded={mobileMenuOpen}
          aria-label={mobileMenuOpen ? copy('common', 'common.header.close', '메뉴 닫기') : copy('common', 'common.header.open', '메뉴 열기')}
          className="home-v4-mobile-trigger"
          onClick={toggleMobileMenu}
          ref={mobileTriggerRef}
          type="button"
        >
          <span aria-hidden="true" />
          <span aria-hidden="true" />
          <span aria-hidden="true" />
        </button>
        <SampleLanguageSwitch onLanguageChange={() => { setMobileMenuOpen(false); closeDesktopMenu(false) }} />
      </div>

      {desktopMenuItem ? (
        <HomeV4SampleMegaMenu
          id={DESKTOP_MENU_ID}
          item={desktopMenuItem}
          onMouseEnter={cancelDesktopClose}
          onMouseLeave={scheduleDesktopClose}
          onNavigate={() => closeDesktopMenu(false)}
          routePrefix={routePrefix}
        />
      ) : null}

      {mobileMenuOpen ? (
        <HomeV4SampleMobileMenu
          currentHash={location.hash}
          currentPathname={currentPathname}
          currentSearch={location.search}
          id={MOBILE_MENU_ID}
          onNavigate={() => closeMobileMenu(false)}
          routePrefix={routePrefix}
        />
      ) : null}
    </header>
  )
}
