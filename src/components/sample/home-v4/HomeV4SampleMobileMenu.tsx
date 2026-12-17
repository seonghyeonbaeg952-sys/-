import { useState } from 'react'
import { parsePath } from 'react-router'
import { useSiteEditor } from '../../site-editor/useSiteEditor'
import { navigationCopyKey, navigationLabelKey } from '../../../content/siteCopyCommonCatalog'
import { FormattedCopy } from '../../site-editor/FormattedCopy'
import { useSampleLanguage } from '../../../features/sample-language/useSampleLanguage'

type HomeV4SampleMobileMenuProps = {
  currentPathname?: string
  currentSearch?: string
  currentHash?: string
  id: string
  onNavigate: () => void
  routePrefix?: string
}

type MobileMenuLink = {
  href: string
  label: string
}

type MobileMenuSection = {
  id: string
  label: string
  links: MobileMenuLink[]
}

const mobileMenuSections: MobileMenuSection[] = [
  {
    id: 'about',
    label: '합창단 소개',
    links: [
      { href: '/about', label: '합창단 소개' },
      { href: '/spirit', label: '합창단 정신' },
      { href: '/about?section=conductor', label: '지휘자' },
      { href: '/about?section=accompanist', label: '반주자' },
      { href: '/about?section=members', label: '단원 소개' },
      { href: '/about?section=history', label: '연혁' },
    ],
  },
  {
    id: 'spirit',
    label: '합창단 정신',
    links: [
      { href: '/spirit#spirit-overview', label: '합창단 정신 전체 보기' },
      { href: '/spirit#spirit-lineage', label: '이어 온 정신과 연혁' },
      { href: '/spirit#spirit-community', label: '함께 부르는 공동체' },
      { href: '/spirit#spirit-join', label: '함께하기' },
    ],
  },
  {
    id: 'concerts',
    label: '공연·소식',
    links: [
      { href: '/concerts', label: '공연 일정' },
      { href: '/concerts?filter=upcoming', label: '예정 공연' },
      { href: '/concerts?filter=past', label: '지난 공연' },
      { href: '/notices', label: '공지사항' },
      { href: '/notices?filter=important', label: '중요 공지' },
    ],
  },
  {
    id: 'gallery',
    label: '갤러리',
    links: [
      { href: '/gallery?tab=photos', label: '사진' },
      { href: '/gallery?tab=videos', label: '영상' },
      { href: '/gallery?tab=posters', label: '포스터 아카이브' },
    ],
  },
  {
    id: 'join',
    label: '입단 안내',
    links: [
      { href: '/join', label: '입단 안내 전체' },
      { href: '/join?section=eligibility', label: '모집 대상' },
      { href: '/join?section=process', label: '오디션·절차' },
      { href: '/join?section=practice', label: '연습 안내' },
      { href: '/join?section=faq', label: '자주 묻는 질문' },
      {
        href: '/join?section=contact#application',
        label: '입단지원서 작성',
      },
    ],
  },
  {
    id: 'contact',
    label: '후원·문의',
    links: [
      { href: '/contact?section=support', label: '후원 안내' },
      { href: '/contact?section=sponsors', label: '후원사' },
      { href: '/contact?section=performance', label: '문의' },
      { href: '/contact?section=join', label: '입단지원서 작성' },
      { href: '/contact?section=location', label: '오시는 길·지도' },
    ],
  },
]

function currentMenuDestination(pathname: string, search: string, hash: string) {
  const route = pathname.split('/')[1]
  const section = mobileMenuSections.find(({ id }) => id === (route === 'notices' ? 'concerts' : route))
  const params = new URLSearchParams(search)
  if (route === 'contact' && !params.has('section') && hash) params.set('section', hash.slice(1))
  if (route === 'gallery' && !params.has('tab')) params.set('tab', 'photos')

  // Language and search filters do not change the current section.
  const link = section?.links.find(({ href }) => {
    const target = parsePath(href)
    if (target.pathname !== pathname || (!target.search && !target.hash)) return false
    if (target.hash && !target.search) return target.hash === hash
    return [...new URLSearchParams(target.search)].every(([key, value]) => params.get(key) === value)
  })
  return { section, link: link ?? section?.links.find(({ href }) => href === pathname && pathname !== `/${section.id}`) }
}

export function HomeV4SampleMobileMenu({
  currentPathname = '/',
  currentSearch = '',
  currentHash = '',
  id,
  onNavigate,
  routePrefix = '/sample',
}: HomeV4SampleMobileMenuProps) {
  const { copy: copyText } = useSiteEditor()
  const { href: sampleHref, enabled, language } = useSampleLanguage()
  const isEnglish = enabled && language === 'en'
  const current = currentMenuDestination(currentPathname, currentSearch, currentHash)
  const [expandedSectionId, setExpandedSectionId] = useState(current.section?.id ?? 'about')
  const { copy } = useSiteEditor()
  const isHomeActive = currentPathname === '/' || currentPathname === '/home-v4'

  const toggleSection = (sectionId: string) => {
    setExpandedSectionId((currentId) =>
      currentId === sectionId ? '' : sectionId,
    )
  }

  return (
    <div className="home-v4-mobile-menu" id={id}>
      <nav aria-label={copyText("common", "common.fixed.HomeV4SampleMobileMenu.447d6ce0fb", "모바일 주요 메뉴")}>
        <a
          aria-current={isHomeActive ? 'page' : undefined}
          className={`home-v4-mobile-menu__row${isHomeActive ? ' is-active' : ''}`}
          href={sampleHref(routePrefix ? `${routePrefix}/home-v4` : '/')}
          onClick={onNavigate}
        >
          <span><FormattedCopy page="common" id={navigationCopyKey('/')} text={copy('common', navigationCopyKey('/'), '홈')}>{copy('common', navigationCopyKey('/'), '홈')}</FormattedCopy></span>
          <span aria-hidden="true">→</span>
        </a>

        {mobileMenuSections.map((section) => {
          const isExpanded = expandedSectionId === section.id
          const accordionId = `${id}-${section.id}`
          const sectionHref = `/${section.id}`
          const sectionCopyKey = navigationLabelKey(sectionHref, section.label)
          const sectionLabel = copy('common', sectionCopyKey, section.label)
          const isActive = current.section === section

          return (
            <div className="home-v4-mobile-menu__section" key={section.id}>
              <div className={`home-v4-mobile-menu__row${isActive ? ' is-active' : ''}`}>
                <a
                  aria-current={isActive && (!isExpanded || !current.link) ? 'page' : undefined}
                  className="home-v4-mobile-menu__title"
                  href={sampleHref(`${routePrefix}${sectionHref}`)}
                  onClick={onNavigate}
                >
                  <FormattedCopy page="common" id={sectionCopyKey} text={sectionLabel}>{sectionLabel}</FormattedCopy>
                </a>
                <button
                  aria-controls={accordionId}
                  aria-expanded={isExpanded}
                  aria-label={isEnglish ? `${sectionLabel} submenu` : `${sectionLabel} 하위 메뉴`}
                  className="home-v4-mobile-menu__indicator"
                  onClick={() => toggleSection(section.id)}
                  type="button"
                >
                  <span aria-hidden="true">{isExpanded ? '−' : '+'}</span>
                </button>
              </div>
              <div
                className="home-v4-mobile-menu__accordion"
                data-expanded={isExpanded}
                id={accordionId}
                inert={!isExpanded}
              >
                {section.links.map((link) => (
                  <a
                    aria-current={isExpanded && current.link === link ? 'page' : undefined}
                    href={sampleHref(`${routePrefix}${link.href}`)}
                    key={link.href}
                    onClick={onNavigate}
                  >
                    <FormattedCopy page="common" id={navigationLabelKey(link.href, link.label)} text={copy('common', navigationLabelKey(link.href, link.label), link.label)}>{copy('common', navigationLabelKey(link.href, link.label), link.label)}</FormattedCopy>
                  </a>
                ))}
              </div>
            </div>
          )
        })}
      </nav>
    </div>
  )
}
