import { useState, type ReactNode } from 'react'
import { toggleMark } from 'prosemirror-commands'
import type { Command, EditorState } from 'prosemirror-state'
import { redo, redoDepth, undo, undoDepth } from 'prosemirror-history'
import { noticeTextColors, noticeTextSizes, textBlockTypes, type TextBlockType } from '../../lib/noticeArticle'
import { blockLabels } from './noticeArticleDraft'
import { arrangeBlock, currentBlock, setParagraph, textStyle, type BlockAction } from './noticeCommands'
import type { SimpleMark } from './noticeDocument'

const paths = {
  undo: 'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',
  redo: 'm15 5 6 6-6 6m6-6H10a6 6 0 0 0-6 6v2',
  left: 'M3 5h18M3 10h11M3 15h18M3 20h11',
  center: 'M3 5h18M6 10h12M3 15h18M6 20h12',
  right: 'M3 5h18M10 10h11M3 15h18M10 20h11',
  justify: 'M3 5h18M3 10h18M3 15h18M3 20h18',
  bullet: 'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1',
  numbered: 'M10 7h11M10 17h11M3 5l2-1v6M3 10h4M3 15a2 2 0 1 1 3 2l-3 3h4',
  image: 'M3 3h18v18H3zM3 17l5-5 4 4 3-3 6 6M16 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
  link: 'M9 15l6-6m-4-3 2-2a5 5 0 0 1 7 7l-2 2M6 11l-2 2a5 5 0 0 0 7 7l2-2',
  divider: 'M3 12h18M8 6h8M8 18h8',
  clear: 'M5 20h15m-9 0-1 1-7-7L14 3l7 7-10 10M7 10l7 7',
  highlight: 'm14 3 6 6-10 10-6-6zM6 15l-3 4h6M11 6l6 6',
}
const alignments = { left: '왼쪽 정렬', center: '가운데 정렬', right: '오른쪽 정렬', justify: '양쪽 정렬' } as const
const colorNames = ['먹색', '자주', '빨강', '갈색', '초록', '파랑', '보라', '회색']
type Action = 'image' | 'link' | 'divider'
type Props = {
  state: EditorState
  run: (command: Command) => void
  insert: (kind: Action) => void
  preview: boolean
  togglePreview: () => void
}

function Icon({ name }: { name: keyof typeof paths }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}

export function NoticeToolbar({ state, run, insert, preview, togglePreview }: Props) {
  const [expanded, setExpanded] = useState(false)
  const { node, index } = currentBlock(state)
  const { selection, schema } = state
  const marks = state.storedMarks ?? selection.$from.marks()
  const markValue = (key: 'color' | 'size') => schema.marks[key].isInSet(marks)?.attrs.value ?? ''
  const format = (mark: SimpleMark, name: string, content: ReactNode, shortcut?: string) => (
    <button type="button" aria-label={name} title={name + (shortcut ? ' (' + shortcut + ')' : '')}
      aria-pressed={selection.empty ? Boolean(schema.marks[mark].isInSet(marks)) :
        state.doc.rangeHasMark(selection.from, selection.to, schema.marks[mark])}
      onClick={() => run(toggleMark(schema.marks[mark]))}>{content}</button>
  )
  const paragraph = node?.isTextblock ? node.type.name : 'paragraph'
  return (
    <div className="notice-compose__bar" data-expanded={expanded}
      onMouseDown={event => { if ((event.target as HTMLElement).closest('button')) event.preventDefault() }}>
      <div className="notice-compose__top">
        <strong>{preview ? '본문 미리보기' : '본문'}</strong>
        {!preview && <>
          <button type="button" disabled={!undoDepth(state)} aria-label="실행 취소" title="실행 취소 (Ctrl+Z)" onClick={() => run(undo)}>
            <Icon name="undo" />
          </button>
          <button type="button" disabled={!redoDepth(state)} aria-label="다시 실행" title="다시 실행 (Ctrl+Y)" onClick={() => run(redo)}>
            <Icon name="redo" />
          </button>
          <button type="button" className="notice-compose__expand" aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}>{expanded ? '도구 접기' : '더보기'}</button>
        </>}
        <button type="button" className="notice-compose__view" aria-pressed={preview}
          onClick={togglePreview}>{preview ? '편집으로' : '미리보기'}</button>
      </div>
      {!preview && <>
        <div role="group" aria-label="글자 서식" className="notice-compose__row">
          <select aria-label="문단 모양" title="문단 모양" value={paragraph} onChange={e => run(setParagraph(e.target.value as TextBlockType))}>
            {textBlockTypes.map(type => <option key={type} value={type}>{blockLabels[type]}</option>)}
          </select>
          <select aria-label="글자 크기" title="글자 크기" value={markValue('size')} onChange={e => run(textStyle('size', Number(e.target.value)))}>
            <option value="">기본 크기</option>
            {noticeTextSizes.map(n => <option key={n} value={n}>{n}px</option>)}
          </select>
          {format('bold', '굵게', <b>B</b>, 'Ctrl+B')}
          {format('italic', '기울임', <i>I</i>, 'Ctrl+I')}
          {format('underline', '밑줄', <u>U</u>, 'Ctrl+U')}
          <div className="notice-compose__more">
            {format('strike', '취소선', <s>S</s>, 'Ctrl+Shift+X')}
            {format('highlight', '형광펜', <><Icon name="highlight" />형광펜</>)}
            <select aria-label="글자 색" title="글자 색" value={markValue('color')} style={{ color: markValue('color') || undefined }}
              onChange={e => run(textStyle('color', e.target.value))}>
              <option value="">기본 색</option>
              {noticeTextColors.map((color, i) => <option key={color} style={{ color }} value={color}>● {colorNames[i]}</option>)}
            </select>
            <button type="button" title="글자 서식 지우기" aria-label="글자 서식 지우기" onClick={() => run(textStyle('clear'))}>
              <Icon name="clear" />서식 지우기
            </button>
          </div>
        </div>
        <div role="group" aria-label="문단 및 삽입" className="notice-compose__row">
          <div className="notice-compose__more">
            {(['left', 'center', 'right', 'justify'] as const).map(align => (
              <button key={align} type="button" aria-label={alignments[align]} title={alignments[align]}
                aria-pressed={node?.attrs.align === align} onClick={() => run(setParagraph(undefined, align))}>
                <Icon name={align} />
              </button>
            ))}
            {(['bullet', 'numbered'] as const).map(type => (
              <button key={type} type="button" aria-label={blockLabels[type]} title={blockLabels[type]}
                aria-pressed={paragraph === type} onClick={() => run(setParagraph(paragraph === type ? 'paragraph' : type))}>
                <Icon name={type} />
              </button>
            ))}
          </div>
          {(['image', 'link', 'divider'] as const).map(type => (
            <button key={type} type="button" title={blockLabels[type] + ' 삽입'} onClick={() => insert(type)}>
              <Icon name={type} />{type === 'link' ? '링크' : blockLabels[type]}
            </button>
          ))}
          <select aria-label="문단 편집" value="" onChange={e => run(arrangeBlock(e.target.value as BlockAction))}>
            <option disabled value="">문단 편집</option>
            <option value="after">아래에 문단 추가</option>
            <option value="up" disabled={!index}>위로 이동</option>
            <option value="down" disabled={index >= state.doc.childCount - 1}>아래로 이동</option>
            <option value="duplicate">복제</option>
            <option value="delete">삭제</option>
          </select>
        </div>
      </>}
    </div>
  )
}
