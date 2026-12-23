type PaperField = {
  key: string
  label: { ko: string; en: string }
  maxLength: number
  type?: 'date' | 'email' | 'tel' | 'textarea'
}

const groups = [
  {
    label: { ko: '응시원서 추가 항목', en: 'Additional application details' },
    fields: [
      { key: 'hanjaName', label: { ko: '성명 (한자)', en: 'Name in Chinese characters' }, maxLength: 100 },
      { key: 'englishName', label: { ko: '성명 (영문)', en: 'Name in English' }, maxLength: 100 },
      { key: 'telephone', label: { ko: '기타 연락처', en: 'Additional phone number' }, maxLength: 30, type: 'tel' },
      { key: 'address', label: { ko: '주소', en: 'Address' }, maxLength: 250 },
      { key: 'email', label: { ko: '이메일', en: 'Email address' }, maxLength: 254, type: 'email' },
      { key: 'parentOccupation', label: { ko: '부모님 직업', en: 'Parent or guardian occupation' }, maxLength: 120 },
      { key: 'elementary', label: { ko: '초등학교 학력', en: 'Elementary school details' }, maxLength: 200 },
      { key: 'middle', label: { ko: '중학교 학력', en: 'Middle school details' }, maxLength: 200 },
      { key: 'high', label: { ko: '고등학교 학력', en: 'High school details' }, maxLength: 200 },
      { key: 'awards', label: { ko: '특기사항 및 수상경력', en: 'Skills and awards' }, maxLength: 3000, type: 'textarea' },
      { key: 'applicantSignature', label: { ko: '신청인란 기재 이름', en: 'Name to print on the applicant line' }, maxLength: 100 },
      { key: 'guardianSignature', label: { ko: '보호자란 기재 이름', en: 'Name to print on the guardian line' }, maxLength: 100 },
    ],
  },
  {
    label: { ko: '자기소개서 추가 항목', en: 'Personal statement' },
    fields: [
      { key: 'experience', label: { ko: '자기소개 및 음악활동 경험', en: 'About you and your musical experience' }, maxLength: 5000, type: 'textarea' },
      { key: 'vision', label: { ko: '장래희망 또는 비전', en: 'Future plans or aspirations' }, maxLength: 5000, type: 'textarea' },
    ],
  },
  {
    label: { ko: '추천서 추가 항목', en: 'Recommendation details' },
    fields: [
      { key: 'recommendedName', label: { ko: '추천 대상 성명', en: 'Name of the applicant being recommended' }, maxLength: 100 },
      { key: 'recommendationSchool', label: { ko: '추천 대상 학교', en: 'School of the applicant being recommended' }, maxLength: 200 },
      { key: 'recommendationGrade', label: { ko: '추천 대상 학년', en: 'Grade' }, maxLength: 15 },
      { key: 'recommendationClass', label: { ko: '추천 대상 반', en: 'Class' }, maxLength: 15 },
      { key: 'recommendationReason', label: { ko: '추천 사유', en: 'Reason for recommendation' }, maxLength: 5000, type: 'textarea' },
      { key: 'recommendationDate', label: { ko: '추천일', en: 'Date of recommendation' }, maxLength: 10, type: 'date' },
      { key: 'recommender', label: { ko: '추천인란 기재 이름', en: 'Name to print on the recommender line' }, maxLength: 100 },
    ],
  },
] as const satisfies readonly { label: { ko: string; en: string }; fields: readonly PaperField[] }[]

export type JoinApplicationPaperFieldKey = typeof groups[number]['fields'][number]['key']
export type JoinApplicationPaperValues = Partial<Record<JoinApplicationPaperFieldKey, string>>

const optionalPaperFields = new Set<JoinApplicationPaperFieldKey>([
  'hanjaName', 'englishName',
  'recommendedName', 'recommendationSchool', 'recommendationGrade', 'recommendationClass',
  'recommendationReason', 'recommendationDate', 'recommender',
])

export function isJoinApplicationPaperFieldRequired(key: JoinApplicationPaperFieldKey) {
  return !optionalPaperFields.has(key)
}

export const joinApplicationPaperFieldGroups: readonly {
  label: { ko: string; en: string }
  fields: readonly (PaperField & { key: JoinApplicationPaperFieldKey })[]
}[] = groups

export function normalizeJoinApplicationPaperFields(values: unknown): JoinApplicationPaperValues {
  if (!values || typeof values !== 'object' || Array.isArray(values)) return {}

  const fields = values as Record<string, unknown>
  const result: JoinApplicationPaperValues = {}
  for (const group of joinApplicationPaperFieldGroups) {
    for (const { key } of group.fields) {
      const value = fields[key]
      if (Object.hasOwn(fields, key) && typeof value === 'string' && value.trim()) result[key] = value.trim()
    }
  }
  return result
}
