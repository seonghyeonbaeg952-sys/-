import { useLayoutEffect, useRef, useState } from 'react'
import { NodeSelection, type Command } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { closeHistory } from 'prosemirror-history'
import { encodeNoticeArticle, noticeBlockLimit } from '../../lib/noticeArticle'
import { documentBlocks, readNoticeDocument, type NoticeObject } from './noticeDocument'
import { createNoticeState, placeObject, selectBlock } from './noticeCommands'
import { templateBlocks, type NoticePhotoDrafts } from './noticeArticleDraft'
import type { NoticeObjectDraft } from './NoticeBlockInput'

function openLink(view: EditorView): NoticeObjectDraft {
  const { doc, selection } = view.state
  const text = selection.$from.sameParent(selection.$to) && selection.$from.parent.isTextblock
    ? doc.textBetween(selection.from, selection.to, ' ', ' ').trim() : ''
  return { block: { type: 'link', text, url: '' }, editing: false }
}

export function useNoticeEditor(value: string, photos: NoticePhotoDrafts, disabled: boolean, onChange: (value: string) => void) {
  const mount = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView | null>(null)
  const latest = useRef({ disabled, onChange })
  const [draft, setDraft] = useState<NoticeObjectDraft | null>(null)
  const [message, setMessage] = useState('')
  // AdminRecordForm remounts per record. Keep the editor alive across preview and form updates
  // so React never replaces the browser's Korean composition or text selection.
  const [initial] = useState(() => createNoticeState(value, photos, view => setDraft(openLink(view))))
  const [state, setState] = useState(initial)

  useLayoutEffect(() => {
    latest.current = { disabled, onChange }
    if (editor.current?.editable === disabled) editor.current.setProps({ editable: () => !disabled })
  }, [disabled, onChange])

  useLayoutEffect(() => {
    function editObject(view: EditorView, position: number) {
      const node = view.state.doc.nodeAt(position)
      const type = node?.type.name
      if (!view.editable || !node || (type !== 'image' && type !== 'link')) return false
      view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, position)))
      setDraft({ block: { type, ...node.attrs } as NoticeObject, editing: true })
      return true
    }

    const view = new EditorView(mount.current, {
      state: initial,
      attributes: {
        class: 'notice-article notice-compose__document', role: 'textbox',
        'aria-label': '공지 본문', 'aria-multiline': 'true', tabindex: '0', spellcheck: 'true',
      },
      editable: () => !latest.current.disabled,
      scrollMargin: { top: 185, bottom: 125, left: 12, right: 12 },
      handleClickOn: (view, _pos, node, start, _event, direct) =>
        direct && node.isAtom && !node.isInline && editObject(view, start),
      handleKeyDown(view, event) {
        const { selection } = view.state
        return event.key === 'Enter' && !event.isComposing && selection instanceof NodeSelection &&
          editObject(view, selection.from)
      },
      handleDOMEvents: {
        paste(view, event) {
          const files = event.clipboardData?.files
          if (!view.editable || !files?.length || !files[0].type.startsWith('image/')) return false
          event.preventDefault()
          if (files.length !== 1) {
            setMessage('사진은 한 장씩 붙여넣어 주세요.')
            return true
          }
          try {
            const url = photos.add(files[0])
            setDraft({ block: { type: 'image', url, alt: '', caption: '' }, editing: false })
          } catch (error) {
            setMessage(error instanceof Error ? error.message : '사진을 다시 선택해 주세요.')
          }
          return true
        },
      },
      dispatchTransaction(tr) {
        if (latest.current.disabled && tr.docChanged) return
        const next = view.state.apply(tr)
        if (tr.docChanged) {
          const article = readNoticeDocument(next.doc)
          if (article.blocks.length > noticeBlockLimit) {
            setMessage('본문은 최대 ' + noticeBlockLimit + '개 문단입니다. 문단을 합치거나 나눠 붙여넣어 주세요.')
            return
          }
          setMessage('')
          latest.current.onChange(encodeNoticeArticle(article))
        }
        view.updateState(next)
        setState(next)
      },
    })
    editor.current = view
    return () => { editor.current = null; view.destroy() }
  }, [initial, photos])

  function run(command: Command) {
    const view = editor.current
    if (!view || disabled) return
    // Discrete toolbar actions (notably inserting then deleting a photo) need their own undo step.
    command(view.state, tr => view.dispatch(closeHistory(tr)), view)
    view.focus()
  }

  function updateInfo(name: 'summary' | 'importantUntil', text: string) {
    const view = editor.current
    if (view && !disabled) view.dispatch(view.state.tr.setDocAttribute(name, text))
  }

  function insert(kind: 'image' | 'link' | 'divider') {
    if (kind === 'divider') run(placeObject(state.schema.node(kind), false))
    if (kind === 'link' && editor.current) setDraft(openLink(editor.current))
    if (kind === 'image') setDraft({ block: { type: 'image', url: '', alt: '', caption: '' }, editing: false })
  }

  function confirm(block: NoticeObject) {
    run(placeObject(state.schema.node(block.type, block), Boolean(draft?.editing)))
    setDraft(null)
  }

  function applyTemplate(index: number) {
    run(({ tr, doc, schema }, dispatch) => {
      if (doc.childCount !== 1 || doc.firstChild?.type.name !== 'paragraph' || doc.firstChild.content.size) return false
      tr.replaceWith(0, doc.content.size, documentBlocks(schema, templateBlocks(index)))
      dispatch?.(tr.setSelection(selectBlock(1, tr.doc)).scrollIntoView())
      return true
    })
  }

  return { mount, editor, state, run, updateInfo, applyTemplate, insert, draft, setDraft, confirm, message }
}
