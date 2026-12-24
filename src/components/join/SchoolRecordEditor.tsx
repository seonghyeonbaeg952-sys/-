import { useState } from 'react'
import { formatSchoolRecord, parseSchoolRecord, schoolStatuses, type SchoolLevel, type SchoolRecord } from '../../lib/schoolRecord'
import './school-record-editor.css'

type Props = {
  level: SchoolLevel
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  language: 'ko' | 'en'
  required?: boolean
  error?: string
}

const statuses = ['졸업', '졸업예정', '재학'] as const

const examples = {
  elementary: ['예) 서울초등학교', 'Seoul Elementary', '6'],
  middle: ['예) 서울중학교', 'Seoul Middle', '3'],
  high: ['예) 서울고등학교', 'Seoul High', '3'],
}

function readDraft(value: string, level: SchoolLevel) {
  const parsed = parseSchoolRecord(value, level)
  const excluded = parsed.status === '해당 없음'
  const fields: SchoolRecord = excluded ? { ...parsed, status: '' } : parsed
  return { value, fields, excluded, direct: Boolean(parsed.raw), text: excluded ? '' : value }
}

export function SchoolRecordEditor({ level, id, label, value, onChange, language, required, error }: Props) {
  // The stored string is normalized. Keep unfinished input here so spacing and Korean IME
  // composition survive a round trip through the parent form on each keystroke.
  const [draft, setDraft] = useState(() => readDraft(value, level))
  if (draft.value !== value) setDraft(readDraft(value, level))
  const { fields, excluded, direct } = draft
  const english = language === 'en'
  const example = examples[level]

  function commit(next: typeof draft) {
    const answer = next.excluded ? '해당 없음' : next.direct ? next.text : formatSchoolRecord(next.fields)
    setDraft({ ...next, value: answer })
    onChange(answer)
  }

  function update(changes: Partial<SchoolRecord>) {
    commit({ ...draft, fields: { ...fields, ...changes } })
  }

  function changeMode() {
    if (!direct) {
      setDraft({ ...draft, direct: true, text: value })
      return
    }
    const parsed = readDraft(value, level)
    // Unrecognised legacy text remains visible for correction rather than disappearing.
    if (parsed.fields.raw) parsed.fields = { year: '', school: value, grade: '', status: '' }
    setDraft({ ...parsed, direct: false })
  }

  return (
    <div className="school-record" role="group" id={id} tabIndex={-1}
      aria-labelledby={id + '-label'} aria-invalid={Boolean(error)} aria-describedby={error ? id + '-error' : undefined}>
      <input type="hidden" name={level} value={value} />
      <div className="school-record__header">
        <span id={id + '-label'} className="school-record__title">
          {label}{required && <> <span aria-hidden="true">*</span><span className="sr-only">{english ? ' Required' : ' 필수'}</span></>}
        </span>
        <label className="school-record__skip">
          <input type="checkbox" checked={excluded} onChange={e => commit({ ...draft, excluded: e.target.checked })} />
          {english ? 'Not applicable' : '해당 없음'}
        </label>
        {!excluded && <button type="button" onClick={changeMode} aria-controls={id + '-fields'}>
          {direct ? (english ? 'Use fields' : '칸별 입력') : (english ? 'Free text' : '직접 입력')}
        </button>}
      </div>
      {!excluded && <div className="school-record__fields" id={id + '-fields'}>
        {direct ? (
          <input className="school-record__direct" aria-labelledby={id + '-label'} aria-required={required}
            aria-describedby={error ? id + '-error' : undefined} maxLength={200} type="text" value={draft.text}
            onChange={e => commit({ ...draft, text: e.target.value })} />
        ) : <>
          <label>{english ? 'Year' : '연도'}
            <input type="text" inputMode="numeric" maxLength={4} placeholder="YYYY" value={fields.year}
              onChange={e => update({ year: e.target.value.replace(/\D/g, '') })} />
          </label>
          <label>{english ? 'School name' : '학교명'}
            <input type="text" maxLength={200} placeholder={example[english ? 1 : 0]} value={fields.school}
              onChange={e => update({ school: e.target.value })} />
          </label>
          <label>{english ? 'Grade' : '학년'}
            <input type="text" inputMode="numeric" maxLength={2} placeholder={(english ? 'e.g. ' : '예) ') + example[2]} value={fields.grade}
              onChange={e => update({ grade: e.target.value.replace(/\D/g, '') })} />
          </label>
          <label>{english ? 'Status' : '학적 상태'}
            <select value={fields.status} onChange={e => update({ status: e.target.value as SchoolRecord['status'] })}>
              <option value="">{english ? 'Select' : '선택'}</option>
              {statuses.map(status =>
                <option value={status} key={status}>{english ? schoolStatuses[status] : status}</option>)}
            </select>
          </label>
        </>}
      </div>}
      {error && <p className="school-record__error" id={id + '-error'}>{error}</p>}
    </div>
  )
}
