import { Fragment, type ReactNode } from 'react'
import { noticeBlockRuns, type NoticeRun, type NoticeTextBlock } from '../../lib/noticeArticle'

function FormattedText({ runs }: { runs: NoticeRun[] }) {
  return runs.map((run, index) => {
    let text: ReactNode = run.text
    if (run.highlight) text = <mark>{text}</mark>
    if (run.bold) text = <strong>{text}</strong>
    if (run.italic) text = <em>{text}</em>
    if (run.underline) text = <u>{text}</u>
    if (run.strike) text = <s>{text}</s>
    if (run.size || run.color) {
      return <span key={index} style={{ fontSize: run.size, color: run.color }}>{text}</span>
    }
    return <Fragment key={index}>{text}</Fragment>
  })
}

function listItems(runs: NoticeRun[]) {
  const items: NoticeRun[][] = []
  let line: NoticeRun[] = []
  function finishLine() {
    while (line.length && !line.at(-1)!.text.trimEnd()) line.pop()
    if (line.length) {
      const last = line.at(-1)!
      last.text = last.text.trimEnd()
      items.push(line)
    }
    line = []
  }
  for (const run of runs) {
    run.text.split(/\r\n?|\n/).forEach((part, index) => {
      if (index) finishLine()
      const text = line.length ? part : part.trimStart()
      if (text) line.push({ ...run, text })
    })
  }
  finishLine()
  return items
}

const tags = {
  heading: 'h2', subheading: 'h3', paragraph: 'p', callout: 'p', quote: 'blockquote',
  bullet: 'ul', numbered: 'ol',
} as const

export function NoticeText({ block }: { block: NoticeTextBlock }) {
  const Tag = tags[block.type]
  const runs = noticeBlockRuns(block)
  const list = Tag === 'ul' || Tag === 'ol'
  return (
    <Tag
      className={block.type === 'callout' ? 'notice-article__callout' : undefined}
      data-align={block.align}
      data-rich={block.runs ? '' : undefined}
    >
      {list ? listItems(runs).map((item, index) => <li key={index}><FormattedText runs={item} /></li>)
        : runs.length ? <FormattedText runs={runs} /> : <br />}
    </Tag>
  )
}
