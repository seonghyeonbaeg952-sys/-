import { noticeTextRuns } from '../../lib/noticeArticle'

export function NoticeText({ text }: { text: string }) {
  return noticeTextRuns(text).map((run, index) => {
    if (run.mark === '**') return <strong key={index}>{run.text}</strong>
    if (run.mark === '==') return <mark key={index}>{run.text}</mark>
    return run.text
  })
}
