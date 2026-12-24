import { formatSchoolRecord, isSchoolLevel, parseSchoolRecord } from '../../lib/schoolRecord'
import { isJoinApplicationPaperFieldRequired, joinApplicationPaperFieldGroups, normalizeJoinApplicationPaperFields, type JoinApplicationPaperFieldKey, type JoinApplicationPaperValues } from '../../lib/joinApplicationPaperFields'

export const joinPartOptions = [
  { value: 'soprano', label: '소프라노' },
  { value: 'alto', label: '알토' },
  { value: 'tenor', label: '테너' },
  { value: 'bass', label: '베이스' },
] as const

export type JoinPart = typeof joinPartOptions[number]['value']
export type JoinSchoolLevel = 'elementary' | 'middle' | 'high' | 'university' | 'other'
export type JoinGender = 'female' | 'male' | 'not_specified'
export type JoinApplicationAttachmentKind = 'photo' | 'recommendation'

export const joinApplicationPhotoRequiredMessage = '지원자 사진을 첨부해 주세요.'
export const joinDepartmentRequiredMessage = '대학생은 학과를 입력해 주세요.'
export const joinReligionConsentRequiredMessage = '종교 정보 수집 및 이용에 별도로 동의해 주세요.'
export const joinReligionRequiredMessage = '종교를 입력해 주세요.'
export const joinApplicationReligionMaxLength = 100

export const joinApplicationFileRules = {
  photo: { accept: '.jpg,.jpeg,.png,image/jpeg,image/png', maxBytes: 2 * 1024 * 1024 },
  recommendation: { accept: '.pdf,application/pdf', maxBytes: 3 * 1024 * 1024 },
} as const

export type JoinApplicationValues = {
  applicant_name: string
  birth_date: string
  school: string
  school_level: JoinSchoolLevel | ''
  grade: string
  department: string
  gender: JoinGender | ''
  photo_file: File | null
  recommendation_file: File | null
  applicant_phone: string
  guardian_phone: string
  desired_parts: JoinPart[]
  motivation: string
  privacy_agreed: boolean
  website: string
  paper_fields?: JoinApplicationPaperValues
  religion?: string
  religion_agreed: boolean | null
}

export type JoinApplicationBaseFieldKey = Exclude<keyof JoinApplicationValues, 'paper_fields'>
export type JoinApplicationFieldKey = JoinApplicationBaseFieldKey | JoinApplicationPaperFieldKey
export type JoinApplicationFieldErrors = Partial<Record<JoinApplicationFieldKey, string>>

export function createInitialJoinApplicationValues(): JoinApplicationValues {
  return {
    applicant_name: '', birth_date: '', school: '', school_level: '', grade: '',
    department: '', gender: '', photo_file: null, recommendation_file: null,
    applicant_phone: '', guardian_phone: '', desired_parts: [], motivation: '',
    privacy_agreed: false, website: '', paper_fields: {}, religion: '', religion_agreed: null,
  }
}

function validPhone(value: string) {
  return /^\+?[0-9 ()-]+$/.test(value.trim()) && /^\d{9,15}$/.test(value.replace(/[^0-9]/g, ''))
}

function validCalendarDate(value: string) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : null
  return date && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

const seoulCalendar = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Seoul', calendar: 'gregory', numberingSystem: 'latn', year: 'numeric', month: '2-digit', day: '2-digit',
})

function seoulCalendarDate(now: Date) {
  if (!Number.isFinite(now.getTime())) return ''
  const { year, month, day } = Object.fromEntries(seoulCalendar.formatToParts(now).map(part => [part.type, part.value]))
  return `${year}-${month}-${day}`
}

export function canProvideJoinApplicationReligion(birthDate: string, now: Date | null) {
  if (!now || !validCalendarDate(birthDate)) return false
  const today = seoulCalendarDate(now)
  if (!today) return false
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4))
  return years > 14 || (years === 14 && today.slice(5) >= birthDate.slice(5))
}

export function getJoinApplicationReligion(values: Pick<JoinApplicationValues, 'birth_date' | 'religion' | 'religion_agreed'>, now: Date | null) {
  if (values.religion_agreed !== true || !canProvideJoinApplicationReligion(values.birth_date, now)) return null
  return values.religion?.trim() || null
}

export function getJoinApplicationPaperReview(values: JoinApplicationPaperValues | undefined, language: 'ko' | 'en') {
  const paper = normalizeJoinApplicationPaperFields(values)
  const rows: Array<[string, string]> = []
  for (const group of joinApplicationPaperFieldGroups) {
    for (const { key, label } of group.fields) {
      const value = paper[key]
      if (!value) continue
      const display = language === 'en' && isSchoolLevel(key)
        ? formatSchoolRecord(parseSchoolRecord(value, key), language)
        : value
      rows.push([label[language], display])
    }
  }
  return rows
}

export function getJoinApplicationFileMediaType(file: File, kind: JoinApplicationAttachmentKind) {
  if (!file.name.includes('.')) return null
  const ext = file.name.split('.').at(-1)?.toLowerCase()
  const mimeType = kind === 'recommendation'
    ? ext === 'pdf' ? 'application/pdf' : null
    : ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : null
  return !file.type || file.type === 'application/octet-stream' || file.type === mimeType ? mimeType : null
}

export function getJoinApplicationFileError(file: File | null, kind: JoinApplicationAttachmentKind): string | undefined {
  if (!file) return undefined
  if (!getJoinApplicationFileMediaType(file, kind)) return kind === 'photo'
    ? '사진은 JPG 또는 PNG 파일을 선택해 주세요.'
    : '추천서는 PDF 파일을 선택해 주세요.'
  if (file.size < 1 || file.size > joinApplicationFileRules[kind].maxBytes) return kind === 'photo'
    ? '사진은 2MB 이하의 파일을 선택해 주세요.'
    : '추천서는 3MB 이하의 파일을 선택해 주세요.'
  return undefined
}

export async function prepareJoinApplicationPortraitPhoto(file: File): Promise<{ file: File } | { error: string }> {
  const url = URL.createObjectURL(file)
  const readError = '사진을 읽지 못했습니다. JPG 또는 PNG 사진을 다시 선택해 주세요.'
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const width = image.naturalWidth
    const height = image.naturalHeight
    if (!width || !height || width > 6000 || height > 6000 || width * height > 16_000_000) return { error: readError }
    if (Math.abs(width / height - 0.75) > 0.02) {
      return { error: '가로 3, 세로 4 비율로 자른 반명함판 사진을 선택해 주세요.' }
    }
    const units = Math.floor(Math.min(width / 3, height / 4, 300))
    if (!units) return { error: readError }

    // Preserve the displayed orientation and discard metadata while producing whole 3-by-4 pixel groups.
    const cropWidth = Math.min(width, height * 3 / 4)
    const cropHeight = cropWidth * 4 / 3
    const canvas = document.createElement('canvas')
    canvas.width = units * 3
    canvas.height = units * 4
    const context = canvas.getContext('2d')
    if (!context) return { error: readError }
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, (width - cropWidth) / 2, (height - cropHeight) / 2, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height)
    const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9))
    if (!jpeg || jpeg.type !== 'image/jpeg' || jpeg.size > joinApplicationFileRules.photo.maxBytes) return { error: readError }
    return { file: new File([jpeg], file.name.replace(/\.[^.]+$/, '.jpg'), { type: jpeg.type }) }
  } catch {
    return { error: readError }
  } finally {
    URL.revokeObjectURL(url)
  }
}

const schoolLevels: readonly JoinSchoolLevel[] = ['elementary', 'middle', 'high', 'university', 'other']
const genders: readonly JoinGender[] = ['female', 'male', 'not_specified']

export function validateJoinApplicationValues(values: JoinApplicationValues, now = new Date()) {
  const errors: JoinApplicationFieldErrors = {}
  if (!values.applicant_name.trim() || values.applicant_name.trim().length > 100) errors.applicant_name = '이름을 100자 이내로 입력해 주세요.'
  const today = seoulCalendarDate(now)
  if (!validCalendarDate(values.birth_date) || values.birth_date > today) errors.birth_date = '올바른 생년월일을 입력해 주세요. 미래 날짜는 사용할 수 없습니다.'
  if (!values.school_level || !schoolLevels.includes(values.school_level)) errors.school_level = '학교 구분을 선택해 주세요.'
  if (!values.school.trim() || values.school.trim().length > 200) errors.school = '학교를 200자 이내로 입력해 주세요.'
  if (!values.grade.trim() || values.grade.trim().length > 24) errors.grade = '학년을 24자 이내로 입력해 주세요.'
  if (values.school_level === 'university') {
    if (!values.department.trim()) errors.department = joinDepartmentRequiredMessage
    else if (values.department.trim().length > 120) errors.department = '학과를 120자 이내로 입력해 주세요.'
  }
  if (!values.gender || !genders.includes(values.gender)) errors.gender = '성별을 선택해 주세요.'
  const photoError = values.photo_file
    ? getJoinApplicationFileError(values.photo_file, 'photo')
    : joinApplicationPhotoRequiredMessage
  const recommendationError = getJoinApplicationFileError(values.recommendation_file, 'recommendation')
  if (photoError) errors.photo_file = photoError
  if (recommendationError) errors.recommendation_file = recommendationError
  if (!validPhone(values.applicant_phone)) errors.applicant_phone = '연락 가능한 본인 전화번호를 입력해 주세요.'
  if (!validPhone(values.guardian_phone)) errors.guardian_phone = '연락 가능한 보호자 전화번호를 입력해 주세요.'
  if (!values.desired_parts.length || values.desired_parts.length > 4 || values.desired_parts.some(part => !joinPartOptions.some(option => option.value === part))) errors.desired_parts = '지원 파트를 한 개 이상 선택해 주세요.'
  if (!values.motivation.trim() || values.motivation.trim().length > 5000) errors.motivation = '지원 동기를 5,000자 이내로 입력해 주세요.'
  if (values.privacy_agreed !== true) errors.privacy_agreed = '개인정보 수집 및 이용에 동의해 주세요.'
  if (canProvideJoinApplicationReligion(values.birth_date, now)) {
    if (values.religion_agreed !== true) errors.religion_agreed = joinReligionConsentRequiredMessage
    else {
      const religion = values.religion?.trim()
      if (!religion) errors.religion = joinReligionRequiredMessage
      else if (religion.length > joinApplicationReligionMaxLength) errors.religion = '종교는 100자 이내로 입력해 주세요.'
    }
  }
  const paper = normalizeJoinApplicationPaperFields(values.paper_fields)
  for (const group of joinApplicationPaperFieldGroups) {
    for (const { key, maxLength, type } of group.fields) {
      const value = paper[key]
      if (!value) {
        if (isJoinApplicationPaperFieldRequired(key)) errors[key] = '이 항목을 입력해 주세요.'
        continue
      }
      if (value.length > maxLength) errors[key] = '이 항목의 입력 한도를 초과했습니다.'
      else if (type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) errors[key] = '올바른 이메일 주소를 입력해 주세요.'
      else if (type === 'tel' && !validPhone(value)) errors[key] = '올바른 전화번호를 입력해 주세요.'
      else if (type === 'date' && !validCalendarDate(value)) errors[key] = '올바른 추천일을 입력해 주세요.'
    }
  }
  return errors
}

export function buildJoinApplicationPayload(values: JoinApplicationValues, joinInfoId: string, submissionId: string) {
  return {
    p_join_info_id: joinInfoId,
    p_submission_id: submissionId,
    p_applicant_name: values.applicant_name.trim(),
    p_birth_date: values.birth_date,
    p_applicant_phone: values.applicant_phone.replace(/[^0-9+]/g, ''),
    p_guardian_phone: values.guardian_phone.replace(/[^0-9+]/g, ''),
    p_school: values.school.trim(),
    p_school_level: values.school_level,
    p_grade: values.grade.trim(),
    p_department: values.school_level === 'university' ? values.department.trim() || null : null,
    p_gender: values.gender,
    p_desired_parts: joinPartOptions.filter(option => values.desired_parts.includes(option.value)).map(option => option.value),
    p_motivation: values.motivation.trim(),
    p_privacy_agreed: values.privacy_agreed,
  }
}
