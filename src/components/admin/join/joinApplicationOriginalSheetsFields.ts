type PrintField = {
  key: string
  label: string
  multiline?: boolean
}

const printGroups = [
  {
    title: '응시원서',
    fields: [
      { key: 'examNumber', label: '응시번호' },
      { key: 'koreanName', label: '성명 (한글)' },
      { key: 'hanjaName', label: '성명 (한자)' },
      { key: 'englishName', label: '성명 (영문)' },
      { key: 'telephone', label: '기타 연락처' },
      { key: 'applicantPhone', label: '본인 휴대전화' },
      { key: 'guardianPhone', label: '보호자 휴대전화' },
      { key: 'address', label: '주소' },
      { key: 'age', label: '나이' },
      { key: 'gender', label: '성별' },
      { key: 'religion', label: '종교' },
      { key: 'email', label: '이메일 주소' },
      { key: 'parentOccupation', label: '부모님 직업' },
      { key: 'elementary', label: '초등학교 학력' },
      { key: 'middle', label: '중학교 학력' },
      { key: 'high', label: '고등학교 학력' },
      { key: 'part', label: '지원 파트' },
      { key: 'awards', label: '특기사항 및 수상경력', multiline: true },
      { key: 'date', label: '신청일 (YYYY-MM-DD)' },
      { key: 'applicantSignature', label: '신청인란 기재 이름' },
      { key: 'guardianSignature', label: '보호자란 기재 이름' },
    ],
  },
  {
    title: '자기소개서',
    fields: [
      { key: 'birthDate', label: '생년월일' },
      { key: 'education', label: '학교·학년·학과' },
      { key: 'experience', label: '자기소개 및 음악활동 경험', multiline: true },
      { key: 'motivation', label: '지원 동기', multiline: true },
      { key: 'vision', label: '장래희망 또는 비전', multiline: true },
    ],
  },
  {
    title: '추천서',
    fields: [
      { key: 'recommendedName', label: '추천 대상 성명' },
      { key: 'recommendationSchool', label: '추천 대상 학교' },
      { key: 'recommendationGrade', label: '추천 대상 학년' },
      { key: 'recommendationClass', label: '추천 대상 반' },
      { key: 'recommendationReason', label: '추천 사유', multiline: true },
      { key: 'recommendationDate', label: '추천일 (YYYY-MM-DD)' },
      { key: 'recommender', label: '추천인란 기재 이름' },
    ],
  },
] as const satisfies ReadonlyArray<{ title: string; fields: ReadonlyArray<PrintField> }>

export type JoinApplicationPrintField = typeof printGroups[number]['fields'][number]['key']

export const joinApplicationPrintGroups: ReadonlyArray<{ title: string; fields: ReadonlyArray<PrintField & { key: JoinApplicationPrintField }> }> = printGroups

export type JoinApplicationPrintValues = Record<JoinApplicationPrintField, string>
