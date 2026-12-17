import { normalizePublicSearch } from '../../utils/publicSearch'
import type { Notice, NoticeCategory } from '../../types/content'
import { formatShortDate } from '../../utils/formatDate'

export const noticeCategoryLabels: Record<NoticeCategory, string> = {
  notice: '공지',
  join: '모집',
  concert: '공연',
  news: '소식',
  press: '보도자료',
  rehearsal: '연습',
}

export function isNoticeCategory(value: string | null): value is NoticeCategory {
  return value !== null && Object.hasOwn(noticeCategoryLabels, value)
}

export function getNoticeCategoryLabel(category: string): string {
  return isNoticeCategory(category)
    ? noticeCategoryLabels[category]
    : category.trim() || '공지'
}

export function filterNotices(
  notices: readonly Notice[],
  filters: { category: 'all' | NoticeCategory; importantOnly: boolean; query: string; sort?: 'important' | 'newest' },
): Notice[] {
  const query = normalizePublicSearch(filters.query)

  const matches = notices.filter((notice) =>
    notice.is_visible
    && (!filters.importantOnly || notice.is_important)
    && (filters.category === 'all' || notice.category === filters.category)
    && (!query || [notice.title, notice.summary, notice.content].some(value => value && normalizePublicSearch(value).includes(query))),
  )
  // Preserve the server's pinned ordering by default. Sort only the filtered copy.
  if (filters.sort !== 'newest') return matches
  const time = (notice: Notice) => {
    const timestamp = Date.parse(notice.created_at)
    return Number.isFinite(timestamp) ? timestamp : -Infinity
  }
  return matches.sort((a, b) => time(b) - time(a))
}

/** Prefer the editor's short introduction unless it would hide a body search hit. */
export function noticePreviewText(notice: Notice, query: string) {
  const summary = notice.summary?.trim()
  const needle = normalizePublicSearch(query)
  if (!summary || (needle && !normalizePublicSearch(summary).includes(needle)
    && normalizePublicSearch(notice.content).includes(needle))) return notice.content
  return summary
}

export function noticeLinkCount(notice: Notice) {
  const links = new Set<string>()
  if (notice.external_url) links.add(notice.external_url)
  for (const block of notice.article?.blocks ?? []) {
    if (block.type === 'link') links.add(block.url)
  }
  return links.size
}

export function getNoticeExcerpt(content: string): string {
  const normalized = content.replace(/\s+/g, ' ').trim()
  if (normalized.length <= 110) return normalized
  let count = 0
  let result = ''
  for (const glyph of graphemes?.segment(normalized) ?? normalized) {
    const character = typeof glyph === 'string' ? glyph : glyph.segment
    if (count++ === 110) {
      // Avoid cutting short Latin words in half, without losing a long unspaced title.
      const preview = /^[a-z]/i.test(character) ? result.replace(/\s+[a-z]{1,24}$/i, '') : result
      return preview.trimEnd() + '…'
    }
    result += character
  }
  return result
}

const graphemes = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('ko', { granularity: 'grapheme' })
  : null

/** Map the whitespace-insensitive match back to whole, unmodified display characters. */
export function getNoticePreview(value: string, query: string, excerpt = false) {
  const text = excerpt ? value.replace(/\s+/gu, ' ').trim() : value
  const needle = normalizePublicSearch(query)
  const offset = needle ? normalizePublicSearch(text).indexOf(needle) : -1
  if (offset < 0) return { before: excerpt ? getNoticeExcerpt(text) : text, match: '', after: '' }

  const glyphs = graphemes ? Array.from(graphemes.segment(text), part => part.segment) : Array.from(text)
  let consumed = 0
  let start = 0
  let end = 0
  while (end < glyphs.length && consumed < offset + needle.length) {
    consumed += normalizePublicSearch(glyphs[end]).length
    end++
    if (consumed <= offset) start = end
  }

  // Give long notices some context before the match, keeping the same preview budget.
  const budget = Math.max(0, 110 - (end - start))
  const from = excerpt ? Math.max(0, start - Math.max(Math.min(38, budget), budget - (glyphs.length - end))) : 0
  const to = excerpt ? Math.min(glyphs.length, Math.max(from + 110, end)) : glyphs.length
  return {
    before: (from ? '…' : '') + glyphs.slice(from, start).join(''),
    match: glyphs.slice(start, end).join(''),
    after: glyphs.slice(end, to).join('') + (to < glyphs.length ? '…' : ''),
  }
}

export function formatNoticeDate(value: string): string {
  return formatShortDate(value).replace(/\s+/g, '').replace(/\.$/, '')
}
