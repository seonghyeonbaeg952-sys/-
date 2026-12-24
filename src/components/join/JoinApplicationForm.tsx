import { PublicFormGuard } from '../common/PublicFormGuard'
import { PrivacyPolicyLink } from '../common/PrivacyPolicyLink'
import { useFormErrorFocus } from '../common/useFormErrorFocus'
import { hasApplicationEdits } from '../common/publicFormNavigation'
import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import { SAMPLE_SUBMISSION_MESSAGES } from '../../lib/sampleSubmissionGuard'
import { SampleDateInput } from '../../features/sample-language/SampleDateInput'
import { workflowRecruitmentPeriod } from '../common/workflowCopy'
import { FormattedCopy } from '../site-editor/FormattedCopy'
import { useSiteEditor } from '../site-editor/useSiteEditor'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

import { pageCopyDefaults } from '../../content/siteCopyPagesCatalog'
import { applicationPrivacy } from '../../content/applicationPrivacy'
import { getJoinApplicationConfig, submitJoinApplication } from '../../lib/joinApplications'
import { isJoinApplicationPaperFieldRequired, joinApplicationPaperFieldGroups, type JoinApplicationPaperFieldKey, type JoinApplicationPaperValues } from '../../lib/joinApplicationPaperFields'
import { getJoinRecruitment } from '../../lib/joinRecruitment'
import { isSchoolLevel } from '../../lib/schoolRecord'
import { SchoolRecordEditor } from './SchoolRecordEditor'
import type { JoinInfoRow } from '../../types/cms'
import { TransitionLink } from '../common/TransitionLink'
import { usePageCopy } from '../site-editor/usePageCopy'
import {
  canProvideJoinApplicationReligion,
  createInitialJoinApplicationValues,
  getJoinApplicationFileError,
  getJoinApplicationPaperReview,
  getJoinApplicationReligion,
  joinApplicationFileRules,
  joinApplicationReligionMaxLength,
  joinPartOptions,
  prepareJoinApplicationPortraitPhoto,
  validateJoinApplicationValues,
  type JoinApplicationAttachmentKind,
  type JoinApplicationBaseFieldKey,
  type JoinApplicationFieldErrors,
  type JoinApplicationFieldKey,
  type JoinApplicationValues,
} from './joinApplicationModel'
import '../../styles/join-application.css'

type ApplicationConfig = NonNullable<Awaited<ReturnType<typeof getJoinApplicationConfig>>['data']>
type ConfigState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: ApplicationConfig; serverTime: number; receivedAt: number }
type Stage = 'edit' | 'review' | 'success'

const fieldIds: Partial<Record<JoinApplicationFieldKey, string>> = {
  applicant_name: 'join-v2-name',
  birth_date: 'join-v2-birth-date',
  gender: 'join-v2-gender',
  school_level: 'join-v2-school-level',
  school: 'join-v2-school',
  grade: 'join-v2-grade',
  department: 'join-v2-department',
  applicant_phone: 'join-v2-applicant-phone',
  guardian_phone: 'join-v2-guardian-phone',
  desired_parts: 'join-v2-parts',
  motivation: 'join-v2-motivation',
  photo_file: 'join-v2-photo',
  recommendation_file: 'join-v2-recommendation',
  privacy_agreed: 'join-v2-privacy',
  religion: 'join-v3-religion',
}

function paperFieldId(key: JoinApplicationFieldKey) {
  return `join-paper-${key}`
}

const schoolLevels = [
  ['elementary', 'elementarySchool'], ['middle', 'middleSchool'], ['high', 'highSchool'],
  ['university', 'university'], ['other', 'otherSchool'],
] as const
const genderOptions = [['female', 'female'], ['male', 'male'], ['not_specified', 'genderNotSpecified']] as const
type JoinCopyKey = keyof typeof pageCopyDefaults.join
const retiredApplicationCopy: Partial<Record<JoinCopyKey, readonly string[]>> = {
  applicationDescription: [
    '모든 항목은 필수입니다. 연락 가능한 전화번호와 학교·학년을 정확히 작성해 주세요.',
    'All fields are required. Please enter phone numbers where we can reach you and your current school and grade.',
    '* 표시된 항목을 작성해 주세요. 사진과 추천서는 선택입니다.',
    'Complete the fields marked *. The photo and recommendation letter are optional.',
    '* 표시된 항목은 필수입니다. 추천서는 선택입니다.',
    'Fields marked * are required. The recommendation letter is optional.',
    '한자명과 영문명만 선택 사항입니다. 반명함판 사진과 추천서 PDF를 미리 준비해 주세요.',
    'Only your names in Chinese characters and English are optional. Please have your ID photo and recommendation letter (PDF) ready.',
  ],
  paperFieldsTitle: ['종이 원서 추가 항목 (선택)', 'Additional paper-form fields (optional)'],
  paperFieldsHelp: [
    '필요한 항목만 작성해 주세요. 서명란에는 인쇄할 이름을 적어 주세요.',
    'Fill in any fields that apply. Enter only the name you want printed on a signature line.',
    '한자명과 영문명을 제외한 모든 항목을 작성해 주세요. 아직 진학하지 않은 학교나 해당 사항이 없는 경력·반은 “해당 없음”으로 적어 주세요. 서명란에는 인쇄할 이름을 적어 주세요.',
    'Complete all fields except the names in Chinese characters and English. Enter “N/A” for schools you have not yet attended, experience or classes that do not apply. Enter the names to print on the signature lines.',
  ],
  religionConsentTitle: ['종교 (선택)', 'Religion (optional)', '종교 정보 제공 여부', 'Consent to share your religion'],
  religionBirthDateHelp: ['생년월일을 입력하면 종교 항목을 작성할 수 있는지 확인합니다.', 'Enter your date of birth to check whether you can complete this field.'],
  religionAgeHelp: ['종교는 만 14세 이상 지원자만 작성할 수 있습니다.', 'This field is only available to applicants aged 14 or older.'],
  religionConsentHelp: [
    '종교 정보는 원서 작성과 입단 심사에 사용합니다. 동의하지 않아도 지원에 불이익이 없습니다.',
    'We use this information to prepare and review your application. Declining consent will not affect your application.',
    '수집 항목은 종교입니다. 입단지원서 작성과 심사에 사용하며 접수일로부터 90일간 보관합니다. 동의하지 않아도 지원에 불이익이 없습니다.',
    'We collect your religion to prepare and review your application and retain it for 90 days from receipt. Declining consent will not affect your application.',
  ],
  portraitPhoto: ['ID photo (3 × 4 cm)'],
  portraitPhotoHelp: ['3×4cm 비율의 세로 사진을 첨부해 주세요. JPG 또는 PNG · 최대 2MB · 제출 시 JPG로 저장'],
}

function useJoinApplicationCopy() {
  const copy = usePageCopy('join')
  const { translate } = useSampleLanguage()
  return (key: JoinCopyKey) => {
    const published = copy(key)
    return retiredApplicationCopy[key]?.includes(published.trim())
      ? translate(pageCopyDefaults.join[key], `join.${key}`)
      : published
  }
}

function ApplicationField({ id, label, error, optional, wide, children }: { id: string; label: string; error?: string; optional?: boolean; wide?: boolean; children: ReactNode }) {
  const { translate } = useSampleLanguage()
  const { copy: copyText } = useSiteEditor()
  const t = usePageCopy('join')
  return (
    <div className={wide ? 'join-application__field join-application__paper-wide' : 'join-application__field'}>
      <label htmlFor={id}>{label}{optional
        ? <span className="join-application__optional"> ({t('optionalField')})</span>
        : <> <span aria-hidden="true">*</span><span className="sr-only">{copyText("join", "join.fixed.JoinApplicationForm.82e405d221", " 필수")}</span></>}</label>
      {children}
      {error ? <p className="join-application__field-error" id={`${id}-error`}>{translate(error)}</p> : null}
    </div>
  )
}

function PhotoPreview({ file, label }: { file: File; label: string }) {
  const imageRef = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const image = imageRef.current
    if (!image) return
    const url = URL.createObjectURL(file)
    image.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return (
    <figure className="join-application__file-summary">
      <img alt={label} className="join-application__photo-preview" height={128} ref={imageRef} width={96} />
      <figcaption>{file.name}</figcaption>
    </figure>
  )
}

function AttachmentField({ kind, file, error, checking, onChange }: {
  kind: JoinApplicationAttachmentKind
  file: File | null
  error?: string
  checking?: boolean
  onChange: (file: File | null) => void
}) {
  const t = useJoinApplicationCopy()
  const isPhoto = kind === 'photo'
  const id = isPhoto ? 'join-v2-photo' : 'join-v2-recommendation'
  const label = t(isPhoto ? 'portraitPhoto' : 'recommendationFile')
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <ApplicationField id={id} label={label} error={error} optional={!isPhoto}>
      <div className="join-application__file-row">
        <input
          accept={joinApplicationFileRules[kind].accept}
          aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`}
          aria-invalid={Boolean(error)}
          aria-label={isPhoto ? label : `${label} (${t('optionalField')})`}
          aria-required={isPhoto}
          required={isPhoto && !file}
          className="sr-only join-application__file-input"
          id={id}
          onChange={event => {
            const selected = event.currentTarget.files?.[0]
            if (selected) onChange(selected)
            event.currentTarget.value = ''
          }}
          ref={inputRef}
          type="file"
        />
        <label className="join-application__file-picker" htmlFor={id}>{t(file ? 'replaceFile' : 'chooseFile')}</label>
        {file || error || checking ? <button
          aria-label={`${t('removeFile')} · ${label}`}
          className="join-application__file-clear"
          onClick={() => { onChange(null); inputRef.current?.focus() }}
          type="button"
        >{t('removeFile')}</button> : null}
      </div>
      <p className="join-application__field-help" id={`${id}-help`}>{t(isPhoto ? 'portraitPhotoHelp' : 'recommendationHelp')}</p>
      {checking ? <p className="join-application__field-help" role="status">{t('checkingPhoto')}</p> : null}
      {file ? <div role="status">
        {isPhoto ? <PhotoPreview file={file} label={label} /> : <span className="join-application__file-summary">{file.name}</span>}
      </div> : null}
    </ApplicationField>
  )
}

export function JoinApplicationPaperEditor({ values, errors, onChange }: {
  values: JoinApplicationPaperValues | undefined
  errors: JoinApplicationFieldErrors
  onChange: (key: JoinApplicationPaperFieldKey, value: string) => void
}) {
  const t = useJoinApplicationCopy()
  const { language, translate } = useSampleLanguage()
  return (
    <details className="join-application__paper-details" id="join-group-paperFieldsTitle" open>
      <summary>{t('paperFieldsTitle')}</summary>
      <div className="join-application__paper-body">
        <p className="join-application__field-help">{t('paperFieldsHelp')}</p>
        {joinApplicationPaperFieldGroups.map(group => (
          <fieldset className="join-application__paper-group" key={group.label.ko}>
            <legend>{group.label[language]}</legend>
            <div className="join-application__field-grid">
              {group.fields.map(({ key, label, maxLength, type }) => {
                const id = paperFieldId(key)
                const error = errors[key]
                const required = isJoinApplicationPaperFieldRequired(key)
                if (isSchoolLevel(key)) {
                  return <SchoolRecordEditor key={key} level={key} id={id} label={label[language]} language={language}
                    value={values?.[key] ?? ''} required={required} error={error && translate(error)}
                    onChange={answer => onChange(key, answer)} />
                }
                const input = {
                  'aria-describedby': error ? `${id}-error` : undefined,
                  'aria-invalid': Boolean(error),
                  id,
                  maxLength,
                  required,
                  value: values?.[key] ?? '',
                }
                return (
                  <ApplicationField key={key} id={id} label={label[language]} error={error} optional={!required} wide={type === 'textarea'}>
                    {type === 'textarea'
                      ? <textarea {...input} rows={4} onChange={event => onChange(key, event.currentTarget.value)} />
                      : <input {...input} type={type ?? 'text'} onChange={event => onChange(key, event.currentTarget.value)} />}
                  </ApplicationField>
                )
              })}
            </div>
          </fieldset>
        ))}
      </div>
    </details>
  )
}

export function JoinApplicationReligionConsent({ value, agreed, eligibility, error, choiceError, onConsentChange, onChange }: {
  value: string
  agreed: boolean | null
  eligibility: 'pending' | 'unavailable' | 'eligible'
  error?: string
  choiceError?: string
  onConsentChange: (agreed: boolean) => void
  onChange: (value: string) => void
}) {
  const t = useJoinApplicationCopy()
  const { language, translate } = useSampleLanguage()
  const id = 'join-v3-religion'
  const eligible = eligibility === 'eligible'
  const guidance = eligible ? 'religionConsentHelp' : eligibility === 'pending' ? 'religionBirthDateHelp' : 'religionAgeHelp'
  return (
    <fieldset className="join-application__religion">
      <legend>{t('religionConsentTitle')}{eligible && <span aria-hidden="true"> *</span>}</legend>
      <p className="join-application__field-help" id={`${id}-help`} role="status">
        {t(guidance)}{eligible && <> <strong>{applicationPrivacy[language].religion}</strong></>}
      </p>
      {eligible && (
        <label className="join-application__religion-consent">
          <input
            aria-describedby={`${id}-help${choiceError ? ` ${id}-choice-error` : ''}`}
            aria-invalid={Boolean(choiceError)}
            checked={agreed === true}
            id={`${id}-consent`}
            name="religion-consent"
            onChange={event => onConsentChange(event.currentTarget.checked)}
            required
            type="checkbox"
          />
          <span>{t('religionConsentAccept')}</span>
        </label>
      )}
      {eligible && choiceError && <p className="join-application__field-error" id={`${id}-choice-error`}>{translate(choiceError)}</p>}
      {eligible && agreed ? (
        <ApplicationField error={error} id={id} label={t('religionField')}>
          <input
            aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
            aria-invalid={Boolean(error)}
            autoComplete="off"
            id={id}
            maxLength={joinApplicationReligionMaxLength}
            required
            onChange={event => onChange(event.currentTarget.value)}
            value={value}
          />
          <p className="join-application__field-help" id={`${id}-hint`}>{t('religionHint')}</p>
        </ApplicationField>
      ) : null}
    </fieldset>
  )
}

export function JoinApplicationForm({ joinInfo }: { joinInfo: JoinInfoRow }) {
  const { isSample, language, translate } = useSampleLanguage()
  const { copy: copyText } = useSiteEditor()
  const t = useJoinApplicationCopy()
  const description = t('applicationDescription')
  const privacy = applicationPrivacy[language]
  const [values, setValues] = useState<JoinApplicationValues>(createInitialJoinApplicationValues)
  const [errors, setErrors] = useState<JoinApplicationFieldErrors>({})
  const focusFirstError = useFormErrorFocus()
  const [stage, setStage] = useState<Stage>('edit')
  const [configState, setConfigState] = useState<ConfigState>({ kind: 'loading' })
  const [configAttempt, setConfigAttempt] = useState(0)
  const [clock, setClock] = useState(() => performance.now())
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [hasUnconfirmedRequest, setHasUnconfirmedRequest] = useState(false)
  const [checkingPhoto, setCheckingPhoto] = useState(false)
  const photoSelection = useRef(0)
  const submissionId = useRef<string | null>(null)
  const attemptedSubmissionId = useRef<string | null>(null)
  const submitGuard = useRef(false)
  const previousStage = useRef<Stage>('edit')
  const reviewHeading = useRef<HTMLHeadingElement>(null)
  const successHeading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    let active = true
    void getJoinApplicationConfig(joinInfo.id).then(result => {
      if (!active) return
      const serverTime = Date.parse(result.data?.server_now ?? '')
      if (result.error || !result.data || !Number.isFinite(serverTime)) {
        setConfigState({ kind: 'error', message: result.error || '신청 서버 정보를 확인할 수 없습니다. 다시 불러와 주세요.' })
        return
      }
      const receivedAt = performance.now()
      setClock(receivedAt)
      setConfigState({ kind: 'ready', data: result.data, serverTime, receivedAt })
    }).catch(() => {
      if (active) setConfigState({ kind: 'error', message: '신청 서버에 연결하지 못했습니다. 연결을 확인한 뒤 다시 불러와 주세요.' })
    })
    return () => { active = false }
  }, [joinInfo.id, configAttempt])

  useEffect(() => {
    if (configState.kind !== 'ready') return
    let timer: ReturnType<typeof setTimeout> | undefined
    const update = () => {
      const tick = performance.now()
      setClock(tick)
      if (timer !== undefined) clearTimeout(timer)
      const serverNow = configState.serverTime + Math.max(0, tick - configState.receivedAt)
      const period = getJoinRecruitment(configState.data, new Date(serverNow))
      if (period.nextChangeAt !== null) {
        timer = setTimeout(update, Math.min(Math.max(period.nextChangeAt - serverNow, 0) + 25, 2_147_483_647))
      }
    }
    const serverNow = configState.serverTime + Math.max(0, performance.now() - configState.receivedAt)
    const period = getJoinRecruitment(configState.data, new Date(serverNow))
    if (period.nextChangeAt !== null) timer = setTimeout(update, Math.min(Math.max(period.nextChangeAt - serverNow, 0) + 25, 2_147_483_647))
    window.addEventListener('focus', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      if (timer !== undefined) clearTimeout(timer)
      window.removeEventListener('focus', update)
      document.removeEventListener('visibilitychange', update)
    }
  }, [configState])

  useEffect(() => {
    if (stage === 'review') reviewHeading.current?.focus()
    if (stage === 'success') successHeading.current?.focus()
    if (stage === 'edit' && previousStage.current === 'review') {
      document.getElementById(errors.religion_agreed ? 'join-v3-religion-consent' : 'join-v2-name')?.focus()
    }
    previousStage.current = stage
  }, [stage, errors.religion_agreed])

  const estimatedServerNow = configState.kind === 'ready'
    ? new Date(configState.serverTime + Math.max(0, clock - configState.receivedAt))
    : null
  const recruitment = configState.kind === 'ready' && estimatedServerNow
    ? getJoinRecruitment(configState.data, estimatedServerNow)
    : null
  const canOfferReligionConsent = canProvideJoinApplicationReligion(values.birth_date, estimatedServerNow)
  const religionForReview = getJoinApplicationReligion(values, estimatedServerNow)
  const canConfirmExistingRequest = stage === 'review' && hasUnconfirmedRequest
  const submissionReady = configState.kind === 'ready' && configState.data.form_version === 3

  function refreshConfig() {
    if (submitGuard.current) return
    setConfigState({ kind: 'loading' })
    setConfigAttempt(attempt => attempt + 1)
  }

  function resetEditedField(key: JoinApplicationFieldKey) {
    setErrors(current => ({ ...current, [key]: undefined }))
    setSubmitError(null)
    submissionId.current = null
    attemptedSubmissionId.current = null
    setHasUnconfirmedRequest(false)
  }

  function changeValue<Key extends JoinApplicationBaseFieldKey>(key: Key, value: JoinApplicationValues[Key]) {
    setValues(current => ({ ...current, [key]: value }))
    resetEditedField(key)
  }

  function changePaperValue(key: JoinApplicationPaperFieldKey, value: string) {
    setValues(current => ({ ...current, paper_fields: { ...current.paper_fields, [key]: value } }))
    resetEditedField(key)
  }

  function changeBirthDate(birthDate: string) {
    const canKeepReligion = canProvideJoinApplicationReligion(birthDate, estimatedServerNow)
    setValues(current => canKeepReligion
      ? { ...current, birth_date: birthDate }
      : { ...current, birth_date: birthDate, religion: '', religion_agreed: null })
    resetEditedField('birth_date')
    if (!canKeepReligion) setErrors(current => ({ ...current, religion: undefined, religion_agreed: undefined }))
  }

  function changeReligionConsent(agreed: boolean) {
    if (!canOfferReligionConsent) return
    setValues(current => ({ ...current, religion_agreed: agreed, religion: agreed ? current.religion : '' }))
    resetEditedField('religion_agreed')
    setErrors(current => ({ ...current, religion: undefined }))
  }

  function changePart(part: JoinApplicationValues['desired_parts'][number], checked: boolean) {
    setValues(current => ({
      ...current,
      desired_parts: checked
        ? [...new Set([...current.desired_parts, part])]
        : current.desired_parts.filter(value => value !== part),
    }))
    resetEditedField('desired_parts')
  }

  function changeSchoolLevel(level: JoinApplicationValues['school_level']) {
    changeValue('school_level', level)
    if (level !== 'university') changeValue('department', '')
  }

  async function selectAttachment(kind: JoinApplicationAttachmentKind, file: File | null) {
    const key = kind === 'photo' ? 'photo_file' : 'recommendation_file'
    if (kind === 'photo') photoSelection.current += 1
    const selection = photoSelection.current
    changeValue(key, null)
    if (kind === 'photo') setCheckingPhoto(false)
    if (!file) return

    const error = getJoinApplicationFileError(file, kind)
    if (error) {
      setErrors(current => ({ ...current, [key]: error }))
      return
    }
    if (kind === 'photo') {
      setCheckingPhoto(true)
      const result = await prepareJoinApplicationPortraitPhoto(file)
      if (selection !== photoSelection.current) return
      setCheckingPhoto(false)
      if ('error' in result) {
        setErrors(current => ({ ...current, photo_file: result.error }))
        return
      }
      changeValue(key, result.file)
      return
    }
    changeValue(key, file)
  }

  function currentServerTime() {
    return configState.kind === 'ready'
      ? new Date(configState.serverTime + Math.max(0, performance.now() - configState.receivedAt))
      : null
  }

  function canSubmitNow() {
    const now = currentServerTime()
    return configState.kind === 'ready' && now && getJoinRecruitment(configState.data, now).canApply
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitGuard.current || checkingPhoto || !canSubmitNow()) return
    setClock(performance.now())
    const nextErrors = validateJoinApplicationValues(values, currentServerTime() ?? undefined)
    if (errors.photo_file) nextErrors.photo_file = errors.photo_file
    if (errors.recommendation_file) nextErrors.recommendation_file = errors.recommendation_file
    setErrors(nextErrors)
    setSubmitError(null)
    if (Object.values(nextErrors).some(Boolean)) {
      focusFirstError(event.currentTarget)
      return
    }
    if (!submissionId.current) submissionId.current = crypto.randomUUID()
    setStage('review')
  }

  async function submit() {
    if (submitGuard.current || stage !== 'review') return
    if (isSample) {
      setSubmitError(SAMPLE_SUBMISSION_MESSAGES.application)
      return
    }
    const confirmingExistingRequest = attemptedSubmissionId.current !== null && attemptedSubmissionId.current === submissionId.current
    if (!canSubmitNow() && !confirmingExistingRequest) {
      setClock(performance.now())
      setSubmitError('현재는 접수할 수 없습니다. 모집 정보를 다시 확인해 주세요.')
      return
    }
    // A birthday in Seoul may fall between reviewing and submitting.
    const now = currentServerTime() ?? undefined
    const currentErrors = validateJoinApplicationValues(values, now)
    if (currentErrors.religion_agreed) {
      setClock(performance.now())
      setErrors(currentErrors)
      setStage('edit')
      return
    }
    submitGuard.current = true
    setSubmitting(true)
    setSubmitError(null)
    const requestId = submissionId.current ?? crypto.randomUUID()
    submissionId.current = requestId
    attemptedSubmissionId.current = requestId
    setHasUnconfirmedRequest(true)
    try {
      const result = await submitJoinApplication(values, joinInfo.id, requestId, now)
      if (result.data === true && !result.error) {
        setValues(createInitialJoinApplicationValues())
        setErrors({})
        setHasUnconfirmedRequest(false)
        setStage('success')
      } else {
        setSubmitError(result.error || '접수 결과를 확인하지 못했습니다. 작성한 내용은 유지됩니다. 같은 내용으로 다시 시도해 주세요.')
      }
    } catch {
      setSubmitError('접수 결과를 확인하지 못했습니다. 연결을 확인한 뒤 같은 내용으로 다시 시도해 주세요.')
    } finally {
      submitGuard.current = false
      setSubmitting(false)
    }
  }

  const inputState = (key: JoinApplicationBaseFieldKey) => ({
    'aria-invalid': Boolean(errors[key]),
    'aria-describedby': errors[key] ? `${fieldIds[key]}-error` : undefined,
  })
  const partDescription = ['join-v2-parts-help', errors.desired_parts ? 'join-v2-parts-error' : ''].filter(Boolean).join(' ')
  const level = schoolLevels.find(([value]) => value === values.school_level)
  const gender = genderOptions.find(([value]) => value === values.gender)
  const reviewRows = [
    [t('name'), values.applicant_name], [t('birth'), values.birth_date],
    [t('gender'), gender ? t(gender[1]) : ''],
    [t('schoolLevel'), level ? t(level[1]) : ''], [t('schoolName'), values.school], [t('grade'), values.grade],
    ...(values.school_level === 'university' && values.department.trim() ? [[t('department'), values.department]] : []),
    [t('applicantPhone'), values.applicant_phone], [t('guardianPhone'), values.guardian_phone],
    [t('desiredParts'), joinPartOptions.filter(part => values.desired_parts.includes(part.value)).map(part => translate(part.label)).join(' · ')],
    [t('motivation'), values.motivation],
    ...getJoinApplicationPaperReview(values.paper_fields, language),
    [t('religionField'), religionForReview ?? t('religionAgeHelp')],
  ]

  return (
    <section className="join-application" id="application" aria-labelledby="join-application-title">
      <PublicFormGuard draft={stage !== 'success' && (checkingPhoto || hasApplicationEdits(values)) ? 'application' : null} />
      <header className="join-application__heading join-application__container">
        <p className="join-application__eyebrow">{<FormattedCopy page="join" id="join.fixed.JoinApplicationForm.9bb6e639c7" text={copyText("join", "join.fixed.JoinApplicationForm.9bb6e639c7", "서울모테트청소년합창단")}>{copyText("join", "join.fixed.JoinApplicationForm.9bb6e639c7", "서울모테트청소년합창단")}</FormattedCopy>}</p>
        <h1 id="join-application-title">{<FormattedCopy page="join" id="join.applicationTitle" text={t('applicationTitle')}>{t('applicationTitle')}</FormattedCopy>}</h1>
        <p><FormattedCopy page="join" id="join.applicationDescription" text={description}>{description}</FormattedCopy></p>
        {recruitment?.periodLabel ? <p className="join-application__period"><strong>{translate(recruitment.label)}</strong><span>{workflowRecruitmentPeriod(recruitment.periodLabel, translate)}</span></p> : null}
      </header>

      <div className="join-application__body join-application__container">
        {stage === 'edit' && recruitment?.canApply && (
          <nav className="join-application__sidebar" aria-label={copyText("join", "join.fixed.JoinApplicationForm.c04713a10b", "지원서 구성")}>
            {(['applicant', 'contact', 'content', 'attachments', 'paperFieldsTitle', 'privacyConsent'] as const).map(section => (
              <button
                key={section}
                type="button"
                aria-controls={`join-group-${section}`}
                onClick={() => {
                  // Keep the application hash and all unsaved fields intact.
                  const group = document.getElementById(`join-group-${section}`)
                  if (group instanceof HTMLDetailsElement) {
                    group.open = true
                    group.querySelector('summary')?.focus({ preventScroll: true })
                  } else group?.focus({ preventScroll: true })
                  group?.scrollIntoView({ block: 'start' })
                }}
              >
                <FormattedCopy page="join" id={`join.${section}`} text={t(section)}>{t(section)}</FormattedCopy>
                <span aria-hidden="true">↓</span>
              </button>
            ))}
          </nav>
        )}
        <div className="join-application__content">
          {stage === 'success' ? (
            <div className="join-application__state" role="status">
              <h2 ref={successHeading} tabIndex={-1}>{<FormattedCopy page="join" id="join.success" text={t('success')}>{t('success')}</FormattedCopy>}</h2>
              <p>{<FormattedCopy page="join" id="join.successHelp" text={t('successHelp')}>{t('successHelp')}</FormattedCopy>}</p>
              <TransitionLink className="join-application__primary" to="/join#join-guide-title">{<FormattedCopy page="join" id="join.back" text={t('back')}>{t('back')}</FormattedCopy>}</TransitionLink>
            </div>
          ) : configState.kind === 'loading' ? (
            <div className="join-application__state" aria-busy="true" role="status">
              <p>{<FormattedCopy page="join" id="join.loading" text={t('loading')}>{t('loading')}</FormattedCopy>}</p>
              <div className="join-application__skeleton" aria-hidden="true"><span /><span /><span /></div>
            </div>
          ) : configState.kind === 'error' ? (
            <div className="join-application__state" role="alert">
              <h2>{<FormattedCopy page="join" id="join.connectionError" text={t('connectionError')}>{t('connectionError')}</FormattedCopy>}</h2>
              <p>{translate(configState.message)}</p>
              <p>{<FormattedCopy page="join" id="join.fixed.JoinApplicationForm.575ae39474" text={copyText("join", "join.fixed.JoinApplicationForm.575ae39474", "서버 연결이 확인되기 전에는 지원서를 제출할 수 없습니다.")}>{copyText("join", "join.fixed.JoinApplicationForm.575ae39474", "서버 연결이 확인되기 전에는 지원서를 제출할 수 없습니다.")}</FormattedCopy>}</p>
              <button className="join-application__primary" onClick={refreshConfig} type="button">{<FormattedCopy page="join" id="join.retry" text={t('retry')}>{t('retry')}</FormattedCopy>}</button>
            </div>
          ) : !recruitment?.canApply && !submitting && !canConfirmExistingRequest ? (
            <div className="join-application__state" role="status">
              <h2>{recruitment?.status === 'before' ? <FormattedCopy page="join" id="join.fixed.JoinApplicationForm.ed306ce8c4" text={copyText("join", "join.fixed.JoinApplicationForm.ed306ce8c4", "아직 모집이 시작되지 않았습니다.")}>{copyText("join", "join.fixed.JoinApplicationForm.ed306ce8c4", "아직 모집이 시작되지 않았습니다.")}</FormattedCopy> : recruitment?.status === 'closed' ? <FormattedCopy page="join" id="join.fixed.JoinApplicationForm.f0f5ccebf3" text={copyText("join", "join.fixed.JoinApplicationForm.f0f5ccebf3", "모집이 마감되었습니다.")}>{copyText("join", "join.fixed.JoinApplicationForm.f0f5ccebf3", "모집이 마감되었습니다.")}</FormattedCopy> : <FormattedCopy page="join" id="join.fixed.JoinApplicationForm.cea3d70866" text={copyText("join", "join.fixed.JoinApplicationForm.cea3d70866", "모집 일정을 확인해 주세요.")}>{copyText("join", "join.fixed.JoinApplicationForm.cea3d70866", "모집 일정을 확인해 주세요.")}</FormattedCopy>}</h2>
              <p>{recruitment?.periodLabel || <FormattedCopy page="join" id="join.fixed.JoinApplicationForm.2a9cfcef5c" text={copyText("join", "join.fixed.JoinApplicationForm.2a9cfcef5c", "모집 일정은 입단 문의를 통해 확인해 주세요.")}>{copyText("join", "join.fixed.JoinApplicationForm.2a9cfcef5c", "모집 일정은 입단 문의를 통해 확인해 주세요.")}</FormattedCopy>}</p>
              <p>{<FormattedCopy page="join" id="join.fixed.JoinApplicationForm.8c5a2d8937" text={copyText("join", "join.fixed.JoinApplicationForm.8c5a2d8937", "이미 작성한 내용은 이 화면에 유지됩니다.")}>{copyText("join", "join.fixed.JoinApplicationForm.8c5a2d8937", "이미 작성한 내용은 이 화면에 유지됩니다.")}</FormattedCopy>}</p>
              {submitError ? <p className="join-application__error" role="alert">{translate(submitError)}</p> : null}
              <button className="join-application__secondary" onClick={refreshConfig} type="button">{<FormattedCopy page="join" id="join.fixed.JoinApplicationForm.c81c65009e" text={copyText("join", "join.fixed.JoinApplicationForm.c81c65009e", "모집 정보 다시 확인")}>{copyText("join", "join.fixed.JoinApplicationForm.c81c65009e", "모집 정보 다시 확인")}</FormattedCopy>}</button>
            </div>
          ) : stage === 'review' ? (
            <div className="join-application__review" aria-busy={submitting}>
              <h2 ref={reviewHeading} tabIndex={-1}>{<FormattedCopy page="join" id="join.reviewTitle" text={t('reviewTitle')}>{t('reviewTitle')}</FormattedCopy>}</h2>
              <dl>
                {reviewRows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                {values.photo_file ? <div><dt>{t('portraitPhoto')}</dt><dd><PhotoPreview file={values.photo_file} label={t('portraitPhoto')} /></dd></div> : null}
                {values.recommendation_file ? <div><dt>{t('recommendationFile')}</dt><dd>{values.recommendation_file.name}</dd></div> : null}
              </dl>
              <p>{translate('개인정보 수집 및 이용에 동의했습니다.')}</p>
              {!submissionReady ? <p role="status">{t('updatedFormPending')}</p> : null}
              {!recruitment?.canApply && canConfirmExistingRequest ? <p role="status">{<FormattedCopy page="join" id="join.fixed.JoinApplicationForm.b9f2d76803" text={copyText("join", "join.fixed.JoinApplicationForm.b9f2d76803", "모집 기간이 지나 이전 요청의 접수 결과만 확인할 수 있습니다. 새로운 내용으로는 제출할 수 없습니다.")}>{copyText("join", "join.fixed.JoinApplicationForm.b9f2d76803", "모집 기간이 지나 이전 요청의 접수 결과만 확인할 수 있습니다. 새로운 내용으로는 제출할 수 없습니다.")}</FormattedCopy>}</p> : null}
              {submitError ? <p className="join-application__error" role="alert">{translate(submitError)}</p> : null}
              <div className="join-application__actions">
                <button className="join-application__secondary" disabled={submitting || !recruitment?.canApply} onClick={() => { setStage('edit'); setSubmitError(null) }} type="button">{<FormattedCopy page="join" id="join.edit" text={t('edit')}>{t('edit')}</FormattedCopy>}</button>
                <button className="join-application__primary" disabled={submitting || !submissionReady} onClick={() => void submit()} type="button">{submitting ? <FormattedCopy page="join" id="join.submitting" text={t('submitting')}>{t('submitting')}</FormattedCopy> : !recruitment?.canApply && canConfirmExistingRequest ? <FormattedCopy page="join" id="join.confirmPrevious" text={t('confirmPrevious')}>{t('confirmPrevious')}</FormattedCopy> : <FormattedCopy page="join" id="join.submit" text={t('submit')}>{t('submit')}</FormattedCopy>}</button>
              </div>
            </div>
          ) : (
            <form className="join-application__form" noValidate onSubmit={review}>
              <div className="join-application__honeypot" aria-hidden="true"><label htmlFor="join-v2-website">{translate('웹사이트')}</label><input autoComplete="off" id="join-v2-website" onChange={event => changeValue('website', event.target.value)} tabIndex={-1} value={values.website} /></div>
              {Object.values(errors).some(Boolean) ? <p className="join-application__error" role="alert">{<FormattedCopy page="join" id="join.fixed.JoinApplicationForm.a71c878907" text={copyText("join", "join.fixed.JoinApplicationForm.a71c878907", "입력 내용을 확인해 주세요. 표시된 항목을 수정한 뒤 다시 확인할 수 있습니다.")}>{copyText("join", "join.fixed.JoinApplicationForm.a71c878907", "입력 내용을 확인해 주세요. 표시된 항목을 수정한 뒤 다시 확인할 수 있습니다.")}</FormattedCopy>}</p> : null}
              <fieldset className="join-application__group" id="join-group-applicant" tabIndex={-1}>
                <legend>{<FormattedCopy page="join" id="join.applicant" text={t('applicant')}>{t('applicant')}</FormattedCopy>}</legend>
                <div className="join-application__field-grid">
                  <ApplicationField id="join-v2-name" label={t('name')} error={errors.applicant_name}><input {...inputState('applicant_name')} autoComplete="name" id="join-v2-name" onChange={event => changeValue('applicant_name', event.target.value)} placeholder={t('namePlaceholder')} required value={values.applicant_name} /></ApplicationField>
                  <ApplicationField id="join-v2-birth-date" label={t('birth')} error={errors.birth_date}><SampleDateInput ariaDescribedBy={errors.birth_date ? 'join-v2-birth-date-error' : undefined} ariaInvalid={Boolean(errors.birth_date)} autoComplete="bday" className="join-application__date-control" id="join-v2-birth-date" label={t('birth')} onChange={value => changeBirthDate(value)} required value={values.birth_date} /></ApplicationField>
                  <ApplicationField id="join-v2-gender" label={t('gender')} error={errors.gender}>
                    <select {...inputState('gender')} id="join-v2-gender" onChange={event => changeValue('gender', event.target.value as JoinApplicationValues['gender'])} required value={values.gender}>
                      <option value="">{t('chooseGender')}</option>
                      {genderOptions.map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}
                    </select>
                  </ApplicationField>
                  <ApplicationField id="join-v2-school-level" label={t('schoolLevel')} error={errors.school_level}>
                    <select {...inputState('school_level')} id="join-v2-school-level" onChange={event => changeSchoolLevel(event.target.value as JoinApplicationValues['school_level'])} required value={values.school_level}>
                      <option value="">{t('chooseSchoolLevel')}</option>
                      {schoolLevels.map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}
                    </select>
                  </ApplicationField>
                  <ApplicationField id="join-v2-school" label={t('schoolName')} error={errors.school}><input {...inputState('school')} autoComplete="organization" id="join-v2-school" maxLength={200} onChange={event => changeValue('school', event.target.value)} placeholder={t('schoolNamePlaceholder')} required value={values.school} /></ApplicationField>
                  <ApplicationField id="join-v2-grade" label={t('grade')} error={errors.grade}><input {...inputState('grade')} id="join-v2-grade" maxLength={24} onChange={event => changeValue('grade', event.target.value)} placeholder={t('gradePlaceholder')} required value={values.grade} /></ApplicationField>
                  {values.school_level === 'university' ? <ApplicationField id="join-v2-department" label={t('department')} error={errors.department}><input {...inputState('department')} id="join-v2-department" maxLength={120} onChange={event => changeValue('department', event.target.value)} placeholder={t('departmentPlaceholder')} required value={values.department} /></ApplicationField> : null}
                </div>
                <JoinApplicationReligionConsent
                  agreed={values.religion_agreed}
                  choiceError={errors.religion_agreed}
                  eligibility={canOfferReligionConsent ? 'eligible' : values.birth_date ? 'unavailable' : 'pending'}
                  error={errors.religion}
                  onChange={value => changeValue('religion', value)}
                  onConsentChange={changeReligionConsent}
                  value={values.religion ?? ''}
                />
              </fieldset>

              <fieldset className="join-application__group" id="join-group-contact" tabIndex={-1}>
                <legend>{<FormattedCopy page="join" id="join.contact" text={t('contact')}>{t('contact')}</FormattedCopy>}</legend>
                <div className="join-application__field-grid">
                  <ApplicationField id="join-v2-applicant-phone" label={t('applicantPhone')} error={errors.applicant_phone}><input {...inputState('applicant_phone')} autoComplete="section-applicant tel" id="join-v2-applicant-phone" onChange={event => changeValue('applicant_phone', event.target.value)} placeholder="010-0000-0000" required type="tel" value={values.applicant_phone} /></ApplicationField>
                  <ApplicationField id="join-v2-guardian-phone" label={t('guardianPhone')} error={errors.guardian_phone}><input {...inputState('guardian_phone')} autoComplete="section-guardian tel" id="join-v2-guardian-phone" onChange={event => changeValue('guardian_phone', event.target.value)} placeholder="010-0000-0000" required type="tel" value={values.guardian_phone} /></ApplicationField>
                </div>
              </fieldset>

              <fieldset className="join-application__group" id="join-group-content" tabIndex={-1}>
                <legend>{<FormattedCopy page="join" id="join.content" text={t('content')}>{t('content')}</FormattedCopy>}</legend>
                <fieldset className="join-application__parts" aria-describedby={partDescription} aria-invalid={Boolean(errors.desired_parts)}>
                  <legend>{<FormattedCopy page="join" id="join.desiredParts" text={t('desiredParts')}>{t('desiredParts')}</FormattedCopy>} <span aria-hidden="true">*</span><span className="sr-only">{copyText("join", "join.fixed.JoinApplicationForm.82e405d221", " 필수")}</span>{<FormattedCopy page="join" id="join.fixed.JoinApplicationForm.a961ad9606" text={copyText("join", "join.fixed.JoinApplicationForm.a961ad9606", " · 복수 선택 가능")}>{copyText("join", "join.fixed.JoinApplicationForm.a961ad9606", " · 복수 선택 가능")}</FormattedCopy>}</legend>
                  <p id="join-v2-parts-help">{<FormattedCopy page="join" id="join.partsHelp" text={t('partsHelp')}>{t('partsHelp')}</FormattedCopy>}</p>
                  <div className="join-application__part-options">
                    {joinPartOptions.map((part, index) => <label key={part.value}><input aria-describedby={partDescription} aria-invalid={Boolean(errors.desired_parts)} checked={values.desired_parts.includes(part.value)} id={index === 0 ? 'join-v2-parts' : `join-v2-parts-${part.value}`} onChange={event => changePart(part.value, event.target.checked)} type="checkbox" value={part.value} />{translate(part.label)}</label>)}
                  </div>
                  {errors.desired_parts ? <p className="join-application__field-error" id="join-v2-parts-error">{translate(errors.desired_parts)}</p> : null}
                </fieldset>
                <ApplicationField id="join-v2-motivation" label={t('motivation')} error={errors.motivation}><textarea {...inputState('motivation')} id="join-v2-motivation" onChange={event => changeValue('motivation', event.target.value)} placeholder={t('motivationPlaceholder')} required rows={4} value={values.motivation} /></ApplicationField>
              </fieldset>

              <fieldset className="join-application__group" id="join-group-attachments" tabIndex={-1}>
                <legend><FormattedCopy page="join" id="join.attachments" text={t('attachments')}>{t('attachments')}</FormattedCopy></legend>
                <div className="join-application__field-grid">
                  <AttachmentField checking={checkingPhoto} error={errors.photo_file} file={values.photo_file} kind="photo" onChange={file => void selectAttachment('photo', file)} />
                  <AttachmentField error={errors.recommendation_file} file={values.recommendation_file} kind="recommendation" onChange={file => void selectAttachment('recommendation', file)} />
                </div>
              </fieldset>

              <JoinApplicationPaperEditor errors={errors} values={values.paper_fields} onChange={changePaperValue} />

              <div className="join-application__privacy" id="join-group-privacyConsent" tabIndex={-1}>
                <h2>{t('privacyConsent')}</h2>
                <div className="join-application__privacy-notice" id="join-privacy-notice">
                  <p>{privacy.purpose}</p>
                  <p>{privacy.fields} {privacy.optional}</p>
                  <p><strong>{privacy.retention}</strong> {privacy.refusal}</p>
                </div>
                <PrivacyPolicyLink />
                <label>
                  <input
                    aria-describedby={errors.privacy_agreed ? 'join-privacy-notice join-v2-privacy-error' : 'join-privacy-notice'}
                    aria-invalid={Boolean(errors.privacy_agreed)}
                    checked={values.privacy_agreed}
                    id="join-v2-privacy"
                    onChange={event => changeValue('privacy_agreed', event.target.checked)}
                    required
                    type="checkbox"
                  />
                  <strong>{translate('개인정보 수집 및 이용 동의 (필수)')}</strong>
                </label>
                {errors.privacy_agreed ? <p className="join-application__field-error" id="join-v2-privacy-error">{translate(errors.privacy_agreed)}</p> : null}
              </div>
              <button className="join-application__primary" disabled={checkingPhoto} type="submit">{<FormattedCopy page="join" id="join.review" text={t('review')}>{t('review')}</FormattedCopy>}</button>
            </form>
          )}

          <div className="join-application__contact">
            <h2>{<FormattedCopy page="join" id="join.auditionInquiry" text={t('auditionInquiry')}>{t('auditionInquiry')}</FormattedCopy>}</h2>
            <TransitionLink to="/contact#form">{<FormattedCopy page="join" id="join.foundationInquiry" text={t('foundationInquiry')}>{t('foundationInquiry')}</FormattedCopy>}</TransitionLink>
          </div>
          {stage !== 'success' ? <TransitionLink className="join-application__secondary" to="/join#join-guide-title">{<FormattedCopy page="join" id="join.back" text={t('back')}>{t('back')}</FormattedCopy>}</TransitionLink> : null}
        </div>
      </div>
    </section>
  )
}
