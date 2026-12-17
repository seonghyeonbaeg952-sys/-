import { useRef, useState } from 'react'
import type { HelpGuide } from './adminHelp'

type Props = { title: string; example: NonNullable<HelpGuide['example']> }

export function AdminHelpExample({ title, example }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [zoom, setZoom] = useState(false)
  const [failed, setFailed] = useState(false)
  const [version, setVersion] = useState(0)

  return (
    <figure className="admin-help__example">
      {failed ? <button type="button" onClick={() => { setVersion(version + 1); setFailed(false) }}>예시 화면 다시 불러오기</button>
        : <button className="admin-help__open" type="button" aria-haspopup="dialog"
            aria-label={title + ' 예시 크게 보기'} onClick={() => dialog.current?.showModal()}>
            <img key={version} src={example.src} alt="" onError={() => setFailed(true)} loading="lazy" decoding="async" />
            <span>예시 크게 보기 ↗</span>
          </button>}
      <figcaption>{example.caption}</figcaption>
      <dialog ref={dialog} className="admin-help__dialog" aria-label={title + ' 예시'} onClose={() => setZoom(false)}>
        <div className="admin-help__tools">
          <strong>{title}</strong>
          <button type="button" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? '화면 맞춤' : '확대'}</button>
          <button type="button" onClick={() => dialog.current?.close()}>닫기</button>
        </div>
        <div key={String(zoom)} className="admin-help__viewer" data-zoom={zoom} tabIndex={0}>
          <img src={example.src} loading="lazy" alt={example.caption} />
        </div>
        <p>{example.caption}</p>
      </dialog>
    </figure>
  )
}
