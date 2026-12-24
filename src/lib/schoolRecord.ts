export const schoolLabels = { elementary: '초등학교', middle: '중학교', high: '고등학교' } as const
export type SchoolLevel = keyof typeof schoolLabels
export const schoolStatuses = {
  졸업: 'Graduated', 졸업예정: 'Expected to graduate', 재학: 'Enrolled', '해당 없음': 'Not applicable',
} as const
export type SchoolRecord = {
  year: string
  school: string
  grade: string
  status: '' | keyof typeof schoolStatuses
  raw?: string
}

export function isSchoolLevel(key: string): key is SchoolLevel {
  return Object.hasOwn(schoolLabels, key)
}

// Keep the existing, readable paper_fields strings. Never infer a missing year or
// a graduation status from a birth date, the application date, or a different row.
export function formatSchoolRecord(record: SchoolRecord, language: 'ko' | 'en' = 'ko') {
  if (record.raw !== undefined) return record.raw
  if (record.status === '해당 없음') return language === 'en' ? schoolStatuses[record.status] : record.status
  const grade = record.grade.trim().replace(/\s*학?년$/, '')
  const year = record.year.trim().replace(/\s*년$/, '')
  const school = record.school.trim()
  if (language === 'en') {
    return [year, school, grade && 'Grade ' + grade, record.status && schoolStatuses[record.status]].filter(Boolean).join(' · ')
  }
  return [year && year + '년', school, grade && grade + '학년', record.status].filter(Boolean).join(' ')
}

export function parseSchoolRecord(value: string, level: SchoolLevel): SchoolRecord {
  const original = value.trim()
  const empty: SchoolRecord = { year: '', school: '', grade: '', status: '' }
  if (!original) return empty
  if (/^(?:해당\s*(?:없음|무)|없음|미해당|미진학|N\/?A)$/i.test(original)) return { ...empty, status: '해당 없음' }

  const unparsed = { ...empty, raw: original }
  let rest = original
  const result = { ...empty }
  const status = /\(?\s*(졸업\s*예정|졸업|재학(?:\s*중)?)\s*\)?$/.exec(rest)
  if (status) {
    result.status = status[1].startsWith('재학') ? '재학' : status[1] === '졸업' ? '졸업' : '졸업예정'
    rest = rest.slice(0, status.index).trim()
  }
  const year = /^(\d{4})\s*년?\s*/.exec(rest)
  if (year) {
    result.year = year[1]
    rest = rest.slice(year[0].length).trim()
  }
  const grade = /(\d{1,2})\s*(?:학?년)?$/.exec(rest)
  if (grade && (grade.index === 0 || !/\d/.test(rest[grade.index - 1]))) {
    result.grade = grade[1]
    rest = rest.slice(0, grade.index).trim()
  }
  const endYear = /(?:^|\s)(\d{4})\s*년$/.exec(rest)
  if (!result.year && endYear) {
    result.year = endYear[1]
    rest = rest.slice(0, endYear.index).trim()
  }
  // Nonstandard answers (including dates with a month or free text) are kept
  // verbatim for editing, the printed row and its overflow continuation.
  if (rest && !rest.endsWith(schoolLabels[level]) && !/학교$|school$/i.test(rest) &&
    (!status && !grade && !year || !/^[a-zA-Z가-힣][a-zA-Z가-힣 .'-]*$/.test(rest))) return unparsed
  if (/[\r\n]|\d+\s*(?:월|년)|[(),]/.test(rest)) return unparsed
  result.school = rest
  return result
}

export function prefillSchoolRecord(level: SchoolLevel, answer: string | undefined, current: string) {
  if (!answer) return current
  if (!current) return answer
  const record = parseSchoolRecord(answer, level)
  if (record.raw || record.status === '해당 없음' || record.school) return answer
  const enrolled = parseSchoolRecord(current, level)
  if (!enrolled.school) return answer
  return formatSchoolRecord({ ...record, school: enrolled.school, grade: record.grade || enrolled.grade })
}
