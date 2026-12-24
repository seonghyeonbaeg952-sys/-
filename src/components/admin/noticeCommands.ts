import { baseKeymap, chainCommands, setBlockType, splitBlockAs, toggleMark } from 'prosemirror-commands'
import { history, redo, undo } from 'prosemirror-history'
import { keymap } from 'prosemirror-keymap'
import { EditorState, NodeSelection, Selection, TextSelection, type Command } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'
import type { Node as DocNode } from 'prosemirror-model'
import { editNoticeArticle, type TextBlockType } from '../../lib/noticeArticle'
import { createNoticeSchema, listType, noticeDocument, type Alignment } from './noticeDocument'
import type { NoticePhotoDrafts } from './noticeArticleDraft'

export function setParagraph(type?: TextBlockType, align?: Alignment): Command {
  return ({ tr, selection: { from, to }, doc, schema }, dispatch) => {
    doc.nodesBetween(from, to, (node, pos) => {
      if (node.isTextblock) tr.setNodeMarkup(pos, type ? schema.nodes[type] : undefined, { align: align ?? node.attrs.align })
      return false
    })
    if (tr.docChanged) dispatch?.(tr.scrollIntoView())
    return tr.docChanged
  }
}

export function textStyle(style: 'size' | 'color' | 'clear', value?: string | number): Command {
  return ({ tr, selection: { empty, from, to }, schema }, dispatch) => {
    const type = style === 'clear' ? undefined : schema.marks[style]
    const mark = value && type ? type.create({ value }) : null
    if (empty) {
      if (mark) tr.addStoredMark(mark)
      else if (type) tr.removeStoredMark(type)
      else tr.setStoredMarks([])
    } else {
      tr.removeMark(from, to, type)
      if (mark) tr.addMark(from, to, mark)
    }
    dispatch?.(tr.scrollIntoView())
    return true
  }
}

export function currentBlock(state: EditorState) {
  const { $from } = state.selection
  const index = $from.index(0)
  const node = state.doc.maybeChild(index)
  const pos = $from.depth ? $from.before(1) : $from.pos
  return { index, node, pos }
}

export type BlockAction = 'up' | 'down' | 'duplicate' | 'delete' | 'after'
export function arrangeBlock(action: BlockAction): Command {
  return (state, dispatch) => {
    const { node, index, pos } = currentBlock(state)
    if (!node) return false
    const { doc, tr, schema } = state
    const end = pos + node.nodeSize
    let target: number
    if (action === 'delete') {
      tr.delete(pos, end)
      target = Math.min(pos, tr.doc.content.size)
    } else if (action === 'duplicate' || action === 'after') {
      target = end
      tr.insert(end, action === 'after' ? schema.node('paragraph') : node)
    } else {
      const before = action === 'up'
      const other = doc.maybeChild(index + (before ? -1 : 1))
      if (!other) return false
      target = before ? pos - other.nodeSize : pos + other.nodeSize
      tr.delete(pos, end).insert(target, node)
    }
    dispatch?.(tr.setSelection(Selection.near(tr.doc.resolve(target))).scrollIntoView())
    return true
  }
}

export function placeObject(object: DocNode, edit: boolean): Command {
  return (state, dispatch) => {
    const { tr, selection } = state
    if (edit) {
      if (!(selection instanceof NodeSelection)) return false
      tr.setNodeMarkup(selection.from, object.type, object.attrs)
    } else {
      // Photos and rules never replace selected text. A link takes the selected words as its label.
      const canReplace = object.type.name === 'link' && selection instanceof TextSelection &&
        selection.$from.sameParent(selection.$to) && !selection.empty
      if (selection instanceof NodeSelection) tr.insert(selection.to, object)
      else {
        if (!selection.empty && !canReplace) tr.setSelection(Selection.near(tr.doc.resolve(selection.to), -1))
        tr.replaceSelectionWith(object)
      }
      let end = tr.selection.from
      tr.doc.forEach((node, pos) => { if (node === object) end = pos + node.nodeSize })
      if (end === tr.doc.content.size) tr.insert(end, state.schema.node('paragraph'))
      tr.setSelection(Selection.near(tr.doc.resolve(end)))
    }
    dispatch?.(tr.scrollIntoView())
    return true
  }
}

export function createNoticeState(value: string, photos: NoticePhotoDrafts, link: (view: EditorView) => void) {
  const schema = createNoticeSchema(photos)
  const newline: Command = ({ tr }, dispatch) => {
    dispatch?.(tr.replaceSelectionWith(schema.node('hard_break')).scrollIntoView())
    return true
  }
  const exitList: Command = (state, dispatch) => {
    const { $from } = state.selection
    return listType($from.parent.type.name) && $from.parent.content.size === 0 &&
      setBlockType(schema.nodes.paragraph)(state, dispatch)
  }
  const enter = splitBlockAs((node, atEnd) => {
    if (!node.isTextblock) return null
    return { type: atEnd && !listType(node.type.name) ? schema.nodes.paragraph : node.type, attrs: node.attrs }
  })
  const backspace: Command = (state, dispatch) => {
    const { $from, empty } = state.selection
    if (!empty || $from.parentOffset || !listType($from.parent.type.name)) return false
    return setBlockType(schema.nodes.paragraph)(state, dispatch)
  }
  return EditorState.create({
    schema, doc: noticeDocument(schema, editNoticeArticle(value)),
    plugins: [
      history({ depth: 80 }),
      keymap({
        'Mod-b': toggleMark(schema.marks.bold), 'Mod-i': toggleMark(schema.marks.italic),
        'Mod-u': toggleMark(schema.marks.underline), 'Mod-Shift-x': toggleMark(schema.marks.strike),
        'Mod-z': undo, 'Mod-y': redo, 'Mod-Shift-z': redo,
        'Mod-k': (_state, _dispatch, view) => { if (view) link(view); return true },
        'Mod-Alt-1': setParagraph('heading'), 'Mod-Alt-2': setParagraph('subheading'),
        'Mod-Alt-0': setParagraph('paragraph'),
        'Alt-ArrowUp': arrangeBlock('up'), 'Alt-ArrowDown': arrangeBlock('down'),
        'Shift-Enter': newline, Backspace: backspace,
        Enter: chainCommands(exitList, enter),
      }),
      keymap(baseKeymap),
    ],
  })
}

export function selectBlock(index: number, doc: DocNode) {
  let pos = 0
  for (let i = 0; i < index; i++) pos += doc.child(i).nodeSize
  return doc.child(index).isTextblock ? TextSelection.create(doc, pos + 1) : NodeSelection.create(doc, pos)
}
