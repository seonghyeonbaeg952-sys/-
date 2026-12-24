import { Schema, type DOMOutputSpec, type MarkSpec, type Node as DocNode, type NodeSpec } from 'prosemirror-model'
import {
  noticeBlockRuns, noticeTextColors, noticeTextSizes, textBlockTypes,
  type NoticeArticleData, type NoticeBlock, type NoticeRun, type NoticeTextBlock, type TextBlockType,
} from '../../lib/noticeArticle'
import type { NoticePhotoDrafts } from './noticeArticleDraft'

export type NoticeObject = Extract<NoticeBlock, { type: 'image' | 'link' }>
export type Alignment = NonNullable<NoticeTextBlock['align']>
export const simpleMarks = ['bold', 'italic', 'underline', 'strike', 'highlight'] as const
export type SimpleMark = typeof simpleMarks[number]
export const listType = (type: string) => type === 'bullet' || type === 'numbered'

function paragraphSpec(type: TextBlockType): NodeSpec {
  const tag = { heading: 'h2', subheading: 'h3', paragraph: 'p', quote: 'blockquote',
    callout: 'p', bullet: 'p', numbered: 'p' }[type]
  return {
    group: 'block', content: 'inline*', attrs: { align: { default: 'left' } },
    toDOM: node => [tag, { 'data-paragraph': type, 'data-align': node.attrs.align,
      class: type === 'callout' ? 'notice-article__callout' : null }, 0],
    parseDOM: [
      { tag: tag + '[data-paragraph="' + type + '"]', priority: 60,
        getAttrs: dom => ({ align: ['center', 'right', 'justify'].includes(dom.dataset.align ?? '') ? dom.dataset.align : 'left' }) },
      ...(type === 'callout' || listType(type) ? [] : [{ tag }]),
      ...(type === 'heading' ? [{ tag: 'h1' }] : []),
      ...(type === 'numbered' ? [{ tag: 'ol > li' }] : []),
      ...(type === 'bullet' ? [{ tag: 'ul > li' }] : []),
    ],
  }
}

function styleMark(type: 'size' | 'color'): MarkSpec {
  const property = type === 'size' ? 'font-size' : 'color'
  return {
    attrs: { value: {} },
    parseDOM: [{ style: property, getAttrs(value) {
      if (type === 'size') {
        const size = Number(value.replace(/px$/, ''))
        return noticeTextSizes.includes(size) ? { value: size } : false
      }
      // CSSOM returns an rgb() string even for a hex colour copied from this editor.
      const hex = value.replace(/^rgb\((\d+), (\d+), (\d+)\)$/, (_, r, g, b) =>
        '#' + [r, g, b].map(channel => Number(channel).toString(16).padStart(2, '0')).join(''))
      return noticeTextColors.includes(hex) ? { value: hex } : false
    } }],
    toDOM: mark => ['span', { style: property + ': ' + mark.attrs.value + (type === 'size' ? 'px' : '') }, 0],
  }
}

// Only the CMS editor loads ProseMirror. Published notices use the shared structured model.
export function createNoticeSchema(photos: Pick<NoticePhotoDrafts, 'imageUrl'>) {
  const textBlocks = Object.fromEntries(textBlockTypes.map(type => [type, paragraphSpec(type)]))
  return new Schema({
    nodes: {
      doc: { content: 'block+', attrs: { summary: { default: '' }, importantUntil: { default: '' } } },
      ...textBlocks,
      divider: { group: 'block', parseDOM: [{ tag: 'hr' }], toDOM: () => ['hr'] },
      image: {
        group: 'block', attrs: { url: {}, alt: {}, caption: {} },
        toDOM(node): DOMOutputSpec {
          const { url, alt, caption } = node.attrs
          const src = photos.imageUrl(url)
          return ['figure', { 'data-notice-object': 'image', title: '사진 수정' },
            src ? ['img', { src, alt }] : ['span', {}, '사진을 다시 선택하세요'],
            ['figcaption', {}, caption || alt]]
        },
      },
      link: {
        group: 'block', attrs: { text: {}, url: {} },
        toDOM: node => ['div', { 'data-notice-object': 'link', title: '링크 수정' }, node.attrs.text + ' ↗'],
      },
      text: { group: 'inline' },
      hard_break: { group: 'inline', inline: true, selectable: false, parseDOM: [{ tag: 'br' }], toDOM: () => ['br'] },
    } as Record<string, NodeSpec>,
    marks: {
      bold: { parseDOM: [{ tag: 'strong' }, { tag: 'b' }, { style: 'font-weight', getAttrs: v => /^(bold|[6-9]00)$/.test(v) ? {} : false }], toDOM: () => ['strong', 0] },
      italic: { parseDOM: [{ tag: 'em' }, { tag: 'i' }, { style: 'font-style=italic' }], toDOM: () => ['em', 0] },
      underline: { parseDOM: [{ tag: 'u' }, { style: 'text-decoration=underline' }], toDOM: () => ['u', 0] },
      strike: { parseDOM: [{ tag: 's' }, { tag: 'del' }, { style: 'text-decoration=line-through' }], toDOM: () => ['s', 0] },
      highlight: { parseDOM: [{ tag: 'mark' }], toDOM: () => ['mark', 0] },
      color: styleMark('color'), size: styleMark('size'),
    },
  })
}

export function documentBlocks(schema: Schema, blocks: NoticeBlock[]) {
  const nodes: DocNode[] = []
  for (const block of blocks) {
    if (block.type === 'image' || block.type === 'link' || block.type === 'divider') {
      nodes.push(schema.node(block.type, block))
      continue
    }
    const lines: DocNode[][] = [[]]
    for (const run of noticeBlockRuns(block)) {
      const marks = simpleMarks.filter(name => run[name]).map(name => schema.mark(name))
      if (run.color) marks.push(schema.mark('color', { value: run.color }))
      if (run.size) marks.push(schema.mark('size', { value: run.size }))
      run.text.split(/\r\n?|\n/).forEach((part, index) => {
        if (index > 0) {
          if (listType(block.type)) lines.push([])
          else lines.at(-1)!.push(schema.node('hard_break'))
        }
        if (part) lines.at(-1)!.push(schema.text(part, marks))
      })
    }
    for (const line of lines) nodes.push(schema.node(block.type, { align: block.align ?? 'left' }, line))
  }
  return nodes.length ? nodes : [schema.node('paragraph')]
}

export function noticeDocument(schema: Schema, article: NoticeArticleData) {
  const { summary, importantUntil, blocks } = article
  return schema.node('doc', { summary, importantUntil }, documentBlocks(schema, blocks))
}

export function readNoticeDocument(doc: DocNode): NoticeArticleData {
  const blocks: NoticeBlock[] = []
  doc.forEach(node => {
    const type = node.type.name
    if (type === 'image' || type === 'link' || type === 'divider') {
      blocks.push({ type, ...node.attrs } as NoticeBlock)
      return
    }
    const runs: NoticeRun[] = []
    node.forEach(child => {
      const run: NoticeRun = { text: child.text ?? '\n' }
      for (const mark of child.marks) {
        const name = mark.type.name
        if (name === 'size' || name === 'color') run[name] = mark.attrs.value
        else run[name as SimpleMark] = true
      }
      runs.push(run)
    })
    const block: NoticeTextBlock = { type: type as TextBlockType, text: runs.map(r => r.text).join(''), runs }
    if (node.attrs.align !== 'left') block.align = node.attrs.align
    const prev = blocks.at(-1)
    if (prev && 'runs' in prev && prev.runs && listType(type) && type === prev.type && prev.align === block.align) {
      prev.text += '\n' + block.text
      prev.runs.push({ text: '\n' }, ...runs)
    } else blocks.push(block)
  })
  // Keep a single unformatted paragraph in the original plain-text column.
  const first = blocks[0]
  if (blocks.length === 1 && first?.type === 'paragraph' && !first.align &&
    first.runs?.every(run => Object.keys(run).length === 1) && !/\*\*|==/.test(first.text)) delete first.runs
  return { summary: doc.attrs.summary, importantUntil: doc.attrs.importantUntil, blocks }
}
