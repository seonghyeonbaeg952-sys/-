import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import { workflowCopy, workflowDate, workflowTextLanguage } from '../../components/common/workflowCopy'
import { EditableLayout } from '../../components/site-editor/EditableLayout'
import { FormattedCopy } from '../../components/site-editor/FormattedCopy'
import { useSiteEditor } from '../../components/site-editor/useSiteEditor'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'

import { ErrorState } from '../../components/common/ErrorState'
import { LoadingState } from '../../components/common/LoadingState'
import { OptimizedImage } from '../../components/common/OptimizedImage'
import { SeoHead } from '../../components/common/SeoHead'
import { FilterSelect } from '../../components/common/FilterSelect'
import {
  formatNoticeDate,
  getNoticeCategoryLabel,
  getNoticePreview,
  isNoticeCategory,
  noticeBrowseResults,
  noticeCategoryLabels,
  noticeLinkCount,
  noticePreviewText,
} from '../../components/notices/noticeViewModel'
import type { Notice } from '../../types/content'
import { useNoticesData } from '../../hooks/usePublicData'
import { usePageCopy } from '../../components/site-editor/usePageCopy'
import { CopyLines } from '../../components/site-editor/SiteCopy'
import '../../styles/notices-page.css'

const defaultCategoryOptions = [
  { value: 'all', label: '전체 분류' },
  ...Object.entries(noticeCategoryLabels).map(([value, label]) => ({ value, label })),
]

function NoticePreview({ value, query, excerpt = false }: { value: string; query: string; excerpt?: boolean }) {
  const { before, match, after } = getNoticePreview(value, query, excerpt)
  return <>{before}{match && <mark>{match}</mark>}{after}</>
}

function NoticeEntry({ notice, query, listSearch, lead, cards, returned }: {
  notice: Notice
  query: string
  listSearch: string
  lead: boolean
  cards: boolean
  returned: boolean
}) {
  const { enabled, language } = useSampleLanguage()
  const english = enabled && language === 'en'
  const { copy } = useSiteEditor()
  const t = usePageCopy('notices')
  const [failedCover, setFailedCover] = useState('')
  const cover = notice.cover_image_url?.trim()
  const showCover = Boolean(cover && cover !== failedCover)
  const excerpt = noticePreviewText(notice, query)
  const files = notice.attachments?.length ?? 0
  const links = noticeLinkCount(notice)
  const categoryKey = `notices.options.${notice.category}`
  const category = copy('notices', categoryKey, getNoticeCategoryLabel(notice.category))
  const priority = copy('notices', 'notices.fixed.NoticesPage.39b62d01a5', '중요 공지')

  return (
    <Link
      id={`notice-row-${notice.id}`}
      aria-current={returned ? 'location' : undefined}
      state={{ fromNoticeList: true }}
      className={`notices-page__row${notice.is_important ? ' notices-page__row--important' : ''}`}
      data-cover={showCover || undefined}
      data-lead={lead && showCover || undefined}
      to={{ pathname: `/notices/${encodeURIComponent(notice.id)}`, search: listSearch ? `?${listSearch}` : '' }}
    >
      {showCover && (
        <OptimizedImage
          className="notices-page__cover"
          decorative
          objectFit="contain"
          onError={() => setFailedCover(cover)}
          priority={lead}
          sizes={lead || cards ? '(max-width: 639px) 92vw, (max-width: 1120px) 45vw, 540px' : '180px'}
          src={cover}
          transform={{ quality: 84, resize: 'contain', width: lead || cards ? 1080 : 420, widths: [320, 540, 760, 1080] }}
        />
      )}
      <span className="notices-page__row-category">
        {notice.is_important && <span className="notices-page__priority">
          <FormattedCopy page="notices" id="notices.fixed.NoticesPage.39b62d01a5" text={priority}>{priority}</FormattedCopy>
        </span>}
        {(!notice.is_important || notice.category !== 'notice') &&
          <FormattedCopy page="notices" id={categoryKey} text={category}>{category}</FormattedCopy>}
      </span>
      <div className="notices-page__row-copy">
        <h2 lang={workflowTextLanguage(notice.title, english)}><NoticePreview value={notice.title} query={query} /></h2>
        {excerpt && <p lang={workflowTextLanguage(excerpt, english)}><NoticePreview value={excerpt} query={query} excerpt /></p>}
        {(files > 0 || links > 0) && (
          <div className="notices-page__availability">
            {files > 0 && <span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                <path d="m20 11-8.4 8.4a6 6 0 0 1-8.5-8.5l8.5-8.4a4 4 0 0 1 5.7 5.7l-8.5 8.4a2 2 0 0 1-2.8-2.8l7.7-7.7" />
              </svg>
              {t('attachments')} {files}
            </span>}
            {links > 0 && <span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                <path d="m14 8 1-1a5 5 0 0 1 7 7l-3 3a5 5 0 0 1-7 0M10 16l-1 1a5 5 0 0 1-7-7l3-3a5 5 0 0 1 7 0M8 12h8" />
              </svg>
              {t('externalLink')} {links}
            </span>}
          </div>
        )}
      </div>
      <time className="notices-page__row-date" dateTime={notice.created_at}>{workflowDate(notice.created_at, formatNoticeDate(notice.created_at), english)}</time>
      <span aria-hidden="true" className="notices-page__row-arrow">→</span>
    </Link>
  )
}

export function NoticesPage() {
  const { enabled, language, translate } = useSampleLanguage()
  const english = enabled && language === 'en'
  const { copy: copyText } = useSiteEditor()
  const t = usePageCopy('notices')
  const categoryOptions = defaultCategoryOptions.map(item => ({ ...item, label: copyText('notices', `notices.options.${item.value}`, item.label) }))
  const noticesData = useNoticesData()
  const { hash } = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const resultsRef = useRef<HTMLDivElement>(null)
  const requestedCategory = searchParams.get('category')
  const category = isNoticeCategory(requestedCategory) ? requestedCategory : 'all'
  const query = searchParams.get('q') ?? ''
  const [searchValue, setSearchValue] = useState(query)
  const searchInput = useRef<HTMLInputElement>(null)
  const importantOnly = searchParams.get('filter') === 'important'
  const cards = searchParams.get('view') === 'cards'
  const sort = searchParams.get('sort') === 'newest' ? 'newest' : 'important'
  const hasFilters = importantOnly || category !== 'all' || searchValue.trim() !== ''

  const { results: filteredNotices, categories, counts, importantCount, showCategories, showPriority } = useMemo(
    () => noticeBrowseResults(noticesData.data, { category, importantOnly, query: searchValue, sort }),
    [noticesData.data, category, importantOnly, searchValue, sort],
  )
  const showCounts = !noticesData.isLoading && !noticesData.error
  const selectedCategory = categoryOptions.find(item => item.value === category)?.label

  function updateFilter(key: 'q' | 'category' | 'filter' | 'view' | 'sort', value: string) {
    // Rapid keyboard changes can arrive before React commits the preceding navigation.
    // Merge with the URL the browser has already accepted, not the previous render.
    const nextParams = new URLSearchParams(window.location.search)
    if (!value || (key !== 'q' && value === 'all')) nextParams.delete(key)
    else nextParams.set(key, value)
    setSearchParams(nextParams, { replace: true, preventScrollReset: true })
  }

  function resetFilters() {
    setSearchValue('')
    searchInput.current?.focus()
    const nextParams = new URLSearchParams(window.location.search)
    for (const key of ['q', 'category', 'filter']) nextParams.delete(key)
    setSearchParams(nextParams, { replace: true, preventScrollReset: true })
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    updateFilter('q', searchValue)
    const results = resultsRef.current
    const target = results?.querySelector<HTMLElement>('.notices-page__row, .notices-page__action') ?? results
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest' })
  }

  const listParams = new URLSearchParams(searchParams)
  if (searchValue) listParams.set('q', searchValue)
  else listParams.delete('q')
  const listSearch = listParams.toString()

  return (
    <div className="notices-page">
      <SeoHead
        description={copyText("notices", "notices.fixed.NoticesPage.0d93e0e1fe", "서울모테트청소년합창단의 입단, 공연, 보도자료와 공식 소식을 확인합니다.")}
        path="/notices"
        title={copyText("notices", "notices.fixed.NoticesPage.a8f562bb9b", "공지사항")}
      />
      <header className="notices-page__hero notices-page__shell">
        <div>
          <p className="notices-page__eyebrow">{<FormattedCopy page="notices" id="notices.fixed.NoticesPage.6441d0206e" text={copyText("notices", "notices.fixed.NoticesPage.6441d0206e", "NEWS & NOTICES")}>{copyText("notices", "notices.fixed.NoticesPage.6441d0206e", "NEWS & NOTICES")}</FormattedCopy>}</p>
          <EditableLayout id="notices.intro.title"><h1 className="notices-page__title">{<FormattedCopy page="notices" id="notices.title" text={t('title')}>{t('title')}</FormattedCopy>}</h1></EditableLayout>
          <EditableLayout id="notices.intro.description"><p className="notices-page__description">
            <FormattedCopy page="notices" id="notices.description" text={t('description')} lineBreaks><CopyLines text={t('description')} /></FormattedCopy>
          </p></EditableLayout>
        </div>
        <div aria-hidden="true" className="notices-page__signature">
          <i>{<FormattedCopy page="notices" id="notices.fixed.NoticesPage.10317061d0" text={copyText("notices", "notices.fixed.NoticesPage.10317061d0", "Notices.")}>{copyText("notices", "notices.fixed.NoticesPage.10317061d0", "Notices.")}</FormattedCopy>}</i>
          <span>{<FormattedCopy page="notices" id="notices.fixed.NoticesPage.f34c03131f" text={copyText("notices", "notices.fixed.NoticesPage.f34c03131f", "SEOUL MOTET YOUTH CHOIR")}>{copyText("notices", "notices.fixed.NoticesPage.f34c03131f", "SEOUL MOTET YOUTH CHOIR")}</FormattedCopy>}</span>
        </div>
      </header>

      <section aria-label={copyText("notices", "notices.fixed.NoticesPage.4eb02c31f4", "공지 목록")} className="notices-page__content notices-page__shell">
        <div className="notices-page__controls" data-compact={!showPriority || undefined} role="group" aria-label={copyText("notices", "notices.fixed.NoticesPage.f889c1a401", "공지 필터")}>
          {showCategories && <div aria-label={`${t('category')}: ${selectedCategory}`} className="notices-page__tabs" role="group">
            {categoryOptions.map(({ value, label }) => {
              if (value !== 'all' && value !== category && !(isNoticeCategory(value) && categories.has(value))) return null
              return (
                <button key={value} type="button" className="notices-page__filter"
                  aria-controls="notice-results" aria-pressed={category === value}
                  onClick={() => updateFilter('category', value)}>
                  {value === 'all' ? <FormattedCopy page="notices" id="notices.all" text={t('all')} /> : label}
                  {showCounts && <span className="notices-page__number">{counts.get(value) ?? 0}</span>}
                </button>
              )
            })}
          </div>}
          <form aria-label={copyText("notices", "notices.fixed.NoticesPage.5e802054bd", "공지 검색")} className="notices-page__search" onSubmit={submitSearch} role="search">
            <label className="sr-only" htmlFor="notice-search">{t('searchPlaceholder')}</label>
            <input
              autoComplete="off"
              id="notice-search"
              ref={searchInput}
              enterKeyHint="search"
              onChange={event => {
                setSearchValue(event.target.value)
                updateFilter('q', event.target.value)
              }}
              placeholder={showPriority ? t('searchPlaceholder') : english ? 'Title or text' : '제목·내용'}
              type="search"
              value={searchValue}
            />
            <button type="submit">{<FormattedCopy page="notices" id="notices.search" text={t('search')}>{t('search')}</FormattedCopy>}</button>
          </form>
          {showPriority && <button type="button" className="notices-page__pinned" aria-controls="notice-results"
            aria-pressed={importantOnly} onClick={() => updateFilter('filter', importantOnly ? '' : 'important')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 3 6 6-3 1-4.5 4.5 1 3L6.5 9.5l3 1L14 6l1-3ZM10.5 13.5 3 21" />
            </svg>
            <FormattedCopy page="notices" id="notices.important" text={t('important')} />
            {showCounts && <span className="notices-page__number">{importantCount}</span>}
          </button>}
          {showPriority && <FilterSelect
            className="notices-page__sort"
            label={t('sort')}
            onChange={value => updateFilter('sort', value === 'newest' ? value : '')}
            options={[{ value: 'important', label: t('importantFirst') }, { value: 'newest', label: t('newestFirst') }]}
            value={sort}
          />}
          <div className="notices-page__view">
            {(['list', 'cards'] as const).map(view => {
              const label = t(view === 'cards' ? 'cardView' : 'listView')
              return (
                <button aria-controls="notice-results" aria-label={label} aria-pressed={cards === (view === 'cards')}
                  key={view} onClick={() => updateFilter('view', view === 'cards' ? view : '')} title={label} type="button">
                  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                    <path d={view === 'cards' ? 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z' : 'M3 5h3m3 0h12M3 12h3m3 0h12M3 19h3m3 0h12'} />
                  </svg>
                </button>
              )
            })}
          </div>
        </div>

        <div
          aria-busy={noticesData.isLoading}
          aria-label={copyText("notices", "notices.fixed.NoticesPage.e71eb2b6df", "공지 검색 결과")}
          className="notices-page__results"
          id="notice-results"
          ref={resultsRef}
          tabIndex={-1}
        >
          {showCounts && (
            <div className={hasFilters && filteredNotices.length ? 'notices-page__feedback' : 'sr-only'}>
              <p aria-live="polite" aria-atomic="true" className="notices-page__count">
                {english ? workflowCopy(translate, '총 {count}건의 공지사항', { count: filteredNotices.length }) : <>
                  <FormattedCopy page="notices" id="notices.fixed.NoticesPage.90252b07ab" text={copyText("notices", "notices.fixed.NoticesPage.90252b07ab", "총 ")} />
                  {filteredNotices.length}
                  <FormattedCopy page="notices" id="notices.fixed.NoticesPage.ef7c0bca0a" text={copyText("notices", "notices.fixed.NoticesPage.ef7c0bca0a", "건의 공지사항")} />
                </>}
              </p>
              {hasFilters && filteredNotices.length > 0 && (
                <button className="notices-page__reset" onClick={resetFilters} type="button">
                  <span aria-hidden="true">↺</span>
                  <FormattedCopy page="notices" id="notices.allAction" text={t('allAction')} />
                </button>
              )}
            </div>
          )}
          {noticesData.isLoading ? (
            <div className="notices-page__state"><LoadingState label={t('loading')} /></div>
          ) : noticesData.error ? (
            <div className="notices-page__state" role="alert">
              <ErrorState
                title={t('error')}
                description={t('connection')}
                action={<button className="notices-page__action" onClick={noticesData.refetch} type="button">{<FormattedCopy page="notices" id="notices.retry" text={t('retry')}>{t('retry')}</FormattedCopy>}</button>}
              />
            </div>
          ) : filteredNotices.length === 0 ? (
            <div className="notices-page__state" role="status">
              <h2>{hasFilters ? <FormattedCopy page="notices" id="notices.noResults" text={t('noResults')}>{t('noResults')}</FormattedCopy> : <FormattedCopy page="notices" id="notices.empty" text={t('empty')}>{t('empty')}</FormattedCopy>}</h2>
              <p>{hasFilters ? <FormattedCopy page="notices" id="notices.noResultsHelp" text={t('noResultsHelp')}>{t('noResultsHelp')}</FormattedCopy> : <FormattedCopy page="notices" id="notices.emptyHelp" text={t('emptyHelp')}>{t('emptyHelp')}</FormattedCopy>}</p>
              {hasFilters ? <button className="notices-page__action" onClick={resetFilters} type="button">{<FormattedCopy page="notices" id="notices.allAction" text={t('allAction')}>{t('allAction')}</FormattedCopy>}</button> : null}
            </div>
          ) : (
            <ul className="notices-page__list" data-view={cards ? 'cards' : 'list'} data-search={searchValue.trim() ? 'true' : undefined}>
              {filteredNotices.map((notice, index) => (
                <li key={notice.id}>
                  <NoticeEntry
                    cards={cards}
                    lead={!cards && index === 0 && notice.is_important && !searchValue.trim()}
                    listSearch={listSearch}
                    notice={notice}
                    query={searchValue}
                    returned={hash === `#notice-row-${encodeURIComponent(notice.id)}`}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
