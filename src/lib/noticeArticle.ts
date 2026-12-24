import { getNoticeExternalUrl } from './noticeResources'

export const textBlockTypes = ['paragraph', 'heading', 'subheading', 'quote', 'callout', 'bullet', 'numbered'] as const
export type TextBlockType = typeof textBlockTypes[number]
export const noticeTextColors = ['#211d20', '#68233a', '#b42318', '#9a4712', '#166047', '#184c89', '#593a91', '#4b5563']
export const noticeTextSizes = [12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48]
export type NoticeRun = {
  text: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  highlight?: boolean
  color?: string
  size?: number
}
export type NoticeTextBlock = {
  type: TextBlockType
  text: string
  align?: 'left' | 'center' | 'right' | 'justify'
  // A missing array identifies older notices whose text may contain ** and ==.
  runs?: NoticeRun[]
}
export type NoticeBlock =
  | NoticeTextBlock
  | { type: 'image'; url: string; alt: string; caption: string }
  | { type: 'link'; url: string; text: string }
  | { type: 'divider' }

export interface NoticeArticleData {
  summary: string
  importantUntil: string
  blocks: NoticeBlock[]
}

// Only formatted notices use an envelope. A plain notice keeps the original text column.
const prefix = 'SMYC_NOTICE_V1:'
export const noticeBlockLimit = 100

function isNoticeBlock(value: unknown): value is NoticeBlock {
  if (!value || typeof value !== 'object' || !('type' in value)) return false
  if (value.type === 'divider') return true
  if (value.type === 'image') return 'url' in value && typeof value.url === 'string'
    && 'caption' in value && typeof value.caption === 'string' && 'alt' in value && typeof value.alt === 'string'
  if (!('text' in value) || typeof value.text !== 'string') return false
  return value.type === 'link' ? 'url' in value && typeof value.url === 'string'
    : textBlockTypes.some(type => type === value.type)
}

function cleanRun(run: NoticeRun): NoticeRun {
  const result: NoticeRun = { text: run.text }
  for (const mark of ['bold', 'italic', 'underline', 'strike', 'highlight'] as const) {
    if (run[mark] === true) result[mark] = true
  }
  if (typeof run.color === 'string' && noticeTextColors.includes(run.color)) result.color = run.color
  if (typeof run.size === 'number' && noticeTextSizes.includes(run.size)) result.size = run.size
  return result
}

function cleanTextBlock({ type, text, align, runs }: NoticeTextBlock): NoticeTextBlock {
  const result: NoticeTextBlock = { type, text }
  if (align === 'left' || align === 'center' || align === 'right' || align === 'justify') result.align = align
  if (runs !== undefined) {
    // The plain text is authoritative. Damaged formatting must never replace it
    // or cause the editor, search index and public page to show different text.
    result.runs = Array.isArray(runs) && runs.every(run => typeof run?.text === 'string')
      && runs.map(run => run.text).join('') === text
      ? runs.filter(run => run.text).map(cleanRun)
      : text ? [{ text }] : []
  }
  return result
}

function decodeArticle(value: string): NoticeArticleData | undefined {
  if (typeof value !== 'string' || !value.startsWith(prefix)) return
  try {
    const input = JSON.parse(value.slice(prefix.length))
    if (typeof input?.summary === 'string' && typeof input.importantUntil === 'string'
      && Array.isArray(input.blocks) && input.blocks.length <= noticeBlockLimit && input.blocks.every(isNoticeBlock)) {
      const blocks = input.blocks.map((block: NoticeBlock) =>
        block.type === 'link' || block.type === 'image' || block.type === 'divider' ? block : cleanTextBlock(block))
      return { summary: input.summary, importantUntil: input.importantUntil, blocks }
    }
  } catch {
    // A legacy text notice can also start with the marker.
  }
}

export function editNoticeArticle(value: string): NoticeArticleData {
  return decodeArticle(value) ?? { summary: '', importantUntil: '', blocks: [{ type: 'paragraph', text: value }] }
}

export function encodeNoticeArticle(article: NoticeArticleData) {
  const [first] = article.blocks
  if (article.blocks.length === 1 && first.type === 'paragraph' && !article.summary && !article.importantUntil
    && !first.align && !first.runs && !first.text.trimStart().startsWith(prefix) && !first.text.match(inlinePattern)) return first.text
  return prefix + JSON.stringify(article)
}

function validNoticeDate(date: string) {
  return !date || (/^\d{4}-\d{2}-\d{2}$/.test(date) && !date.startsWith('0000-') && Number.isFinite(Date.parse(date))
    && new Date(date).toISOString().slice(0, 10) === date)
}

function validText(text: string, multiline = false) {
  return !/[\p{Cc}\p{Bidi_Control}]/u.test(multiline ? text.replace(/[\t\r\n]/g, '') : text)
}

function validBlockText(block: NoticeBlock) {
  if (block.type === 'divider') return true
  if (block.type === 'image') return validText(block.alt) && validText(block.caption)
  return validText(block.text, block.type !== 'link')
}

export function publicNoticeArticle(value: string) {
  const article = decodeArticle(value)
  if (article) return displayNoticeArticle(article)
}

// Only the editing form can supply its own active image URLs.
export function displayNoticeArticle(article: NoticeArticleData, staged?: ReadonlyMap<string, unknown>): NoticeArticleData {
  const blocks: NoticeBlock[] = []
  for (const block of article.blocks) {
    if (!validBlockText(block)) continue
    if (block.type === 'image') {
      const url = staged?.has(block.url) ? block.url : getNoticeExternalUrl(block.url)
      if (url && block.alt.trim()) {
        blocks.push({ type: 'image', url, alt: block.alt, caption: block.caption })
      }
    } else if (block.type === 'divider') blocks.push({ type: 'divider' })
    else if (block.type === 'link') {
      const url = getNoticeExternalUrl(block.url)
      if (url && block.text.trim()) blocks.push({ type: 'link', url, text: block.text })
    } else if (block.text.trim() || (block.type === 'paragraph' && block.runs)) {
      blocks.push(cleanTextBlock(block))
    }
  }
  return {
    summary: validText(article.summary) ? article.summary.trim() : '',
    importantUntil: validNoticeDate(article.importantUntil) ? article.importantUntil : '',
    blocks,
  }
}

export function validateNoticeArticle(article: NoticeArticleData, staged?: ReadonlyMap<string, unknown>) {
  if (!validNoticeDate(article.importantUntil)) return '중요 표시 종료일을 확인해 주세요.'
  if (!validText(article.summary)) return '요약에 허용되지 않는 제어 문자가 있습니다. 문구를 다시 입력해 주세요.'
  for (const [index, block] of article.blocks.entries()) {
    const name = (index + 1) + '번째 '
    if (!validBlockText(block)) {
      return name + '블록에 허용되지 않는 제어 문자가 있습니다. 문구를 다시 입력해 주세요.'
    }
    if (block.type === 'image') {
      if (!staged?.has(block.url) && !getNoticeExternalUrl(block.url)) return name + '사진을 업로드하거나 해당 블록을 삭제해 주세요.'
      if (!block.alt.trim()) return name + '사진의 대체 텍스트를 입력해 주세요.'
    }
    if (block.type === 'link') {
      if (!block.text.trim()) return name + '링크에 표시할 문구를 입력해 주세요.'
      if (!getNoticeExternalUrl(block.url)) return name + '링크에 http:// 또는 https://로 시작하는 주소를 입력해 주세요.'
    }
  }
}

const inlinePattern = /(\*\*|==)([^*=\r\n]+?)\1/g
export function noticeTextRuns(text: string) {
  const runs: Array<{ mark: string; text: string }> = []
  let start = 0
  for (const match of text.matchAll(inlinePattern)) {
    if (match.index > start) runs.push({ mark: '', text: text.slice(start, match.index) })
    runs.push({ mark: match[1], text: match[2] })
    start = match.index + match[0].length
  }
  if (start < text.length) runs.push({ mark: '', text: text.slice(start) })
  return runs
}

export function noticeBlockRuns(block: NoticeTextBlock): NoticeRun[] {
  return block.runs ?? noticeTextRuns(block.text).map(({ text, mark }) => {
    if (mark === '**') return { text, bold: true }
    if (mark === '==') return { text, highlight: true }
    return { text }
  })
}

export function noticeArticleText(article: NoticeArticleData) {
  return article.blocks.map(block => {
    if (block.type === 'divider') return ''
    if (block.type === 'image') return block.caption || block.alt
    if (block.type === 'link') return block.text
    return block.runs ? block.text : noticeTextRuns(block.text).map(run => run.text).join('')
  }).filter(Boolean).join('\n\n')
}
