import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'

import { cleanPayload } from '../../lib/cms'
import { isSignaturePng } from '../../lib/intakeModel'
import type { CmsMutationPayload, CmsRecord, CmsValue } from '../../types/cms'
import { Button } from '../common/Button'
import { AdminFormField } from './AdminFormField'
import { ImageUploader, type ImageUploadState } from './ImageUploader'
import { StagedImageField, type StagedImageHandle } from './StagedImageField'
import { AdminSelect, type AdminSelectOption } from './AdminSelect'
import { AdminSwitch } from './AdminSwitch'
import { AdminTextarea } from './AdminTextarea'

export type AdminFieldType =
  | 'custom'
  | 'date'
  | 'datetime-local'
  | 'email'
  | 'image'
  | 'number'
  | 'select'
  | 'signature'
  | 'switch'
  | 'text'
  | 'textarea'
  | 'url'

type CustomFieldProps = {
  values: Readonly<FormValues>
  error?: string
  onChangeFields: (changes: CmsMutationPayload) => void
  disabled: boolean
  id: string
  value: CmsValue | undefined
  onChange: (value: CmsValue) => void
}

function CustomField({ renderControl, ...props }: CustomFieldProps & {
  renderControl?: (props: CustomFieldProps) => ReactNode
}) {
  return renderControl?.(props) ?? null
}

export type AdminFieldConfig<TRow extends CmsRecord> = {
  accept?: string
  allowManualUrl?: boolean
  allowSvg?: boolean
  description?: string
  folder?: string
  formatValue?: (value: CmsValue | undefined) => CmsValue | undefined
  fullWidth?: boolean
  label: string
  maxSizeMb?: number
  name: Extract<keyof TRow, string>
  options?: AdminSelectOption[]
  placeholder?: string
  renderControl?: (props: CustomFieldProps) => ReactNode
  readOnly?: boolean
  required?: boolean
  rows?: number
  section?: string
  showWhen?: (values: Readonly<FormValues>) => boolean
  type: AdminFieldType
  uploadCommitHint?: string
  uploadOnSave?: boolean
  getTextFeedback?: (value: string) => { count: string; warning?: string }
}

type AdminRecordFormProps<TRow extends CmsRecord> = {
  defaultValues?: CmsMutationPayload
  disabled?: boolean
  fields: Array<AdminFieldConfig<TRow>>
  initialData?: Partial<TRow> | null
  onCancel?: () => void
  onDirtyChange?: (isDirty: boolean) => void
  onSubmit: (payload: CmsMutationPayload) => Promise<boolean>
  stickyActions?: boolean
  submitLabel?: string
  validateFields?: (values: CmsMutationPayload) => FormErrors
}

type FormErrors = Record<string, string | undefined>
type FormValues = Record<string, CmsValue | undefined>

function getInitialFieldValue<TRow extends CmsRecord>(
  field: AdminFieldConfig<TRow>,
  initialData?: Partial<TRow> | null,
  defaultValues?: CmsMutationPayload,
): CmsValue | undefined {
  const initialValue = initialData?.[field.name]
  const defaultValue = defaultValues?.[field.name]
  const value = initialValue ?? defaultValue

  // Structured receipt snapshots are read-only details, not scalar form fields.
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) return ''

  if (field.formatValue) return field.formatValue(value)

  if (value !== undefined) {
    return value
  }

  if (field.type === 'switch') {
    return true
  }

  if (field.type === 'number') {
    return 0
  }

  return ''
}

function normalizeInputValue(
  field: AdminFieldConfig<CmsRecord>,
  value: CmsValue | undefined,
) {
  if (field.type === 'switch') {
    return Boolean(value)
  }

  if (field.type === 'number') {
    if (value === '' || value === undefined || value === null) {
      return null
    }

    return Number(value)
  }

  if (typeof value === 'string' && value.trim() === '' && !field.required) {
    return null
  }

  return value ?? null
}

export function AdminRecordForm<TRow extends CmsRecord>({
  defaultValues,
  disabled = false,
  fields,
  initialData,
  onCancel,
  onDirtyChange,
  onSubmit,
  stickyActions = false,
  submitLabel = '저장',
  validateFields,
}: AdminRecordFormProps<TRow>) {
  const generatedId = useId().replaceAll(':', '')
  const initialValues = useMemo(() => {
    return Object.fromEntries(
      fields.map((field) => [
        field.name,
        getInitialFieldValue(field, initialData, defaultValues),
      ]),
    ) as FormValues
  }, [defaultValues, fields, initialData])

  const [values, setValues] = useState<FormValues>(initialValues)
  const [savedValues, setSavedValues] = useState<FormValues>(initialValues)
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [uploadStates, setUploadStates] = useState<Record<string, ImageUploadState>>({})
  const uploadStatesRef = useRef<Record<string, ImageUploadState>>({})
  const stagedImages = useRef<Record<string, StagedImageHandle | null>>({})
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const submitLock = useRef(false)
  const valuesRef = useRef(values)
  const busy = disabled || isSubmitting
  const hasPendingImage = (current: FormValues, uploads: Record<string, ImageUploadState>) =>
    fields.some(field => {
      const state = uploads[field.name]
      // Let any in-flight upload finish, even if the operator changed modes.
      return state === 'uploading' || (field.showWhen?.(current) !== false && (state === 'selected' || state === 'error'))
    })
  const hasPendingImages = hasPendingImage(values, uploadStates)
  const isDirty = useMemo(
    () =>
      hasPendingImages || fields.some(
        (field) => values[field.name] !== savedValues[field.name],
      ),
    [fields, hasPendingImages, savedValues, values],
  )

  useEffect(() => {
    onDirtyChange?.(isDirty)
  }, [isDirty, onDirtyChange])

  const setValue = (name: string, value: CmsValue) => {
    valuesRef.current = { ...valuesRef.current, [name]: value }
    onDirtyChange?.(hasPendingImage(valuesRef.current, uploadStatesRef.current)
      || fields.some(field => valuesRef.current[field.name] !== savedValues[field.name]))
    setValues(valuesRef.current)
    setErrors((current) => validateFields && Object.values(current).some(Boolean)
      ? getValidationErrors(valuesRef.current)
      : { ...current, [name]: undefined })
    setSubmitError(null)
  }

  const updateUploadState = (name: string, state: ImageUploadState) => {
    uploadStatesRef.current = { ...uploadStatesRef.current, [name]: state }
    onDirtyChange?.(hasPendingImage(valuesRef.current, uploadStatesRef.current)
      || fields.some(field => valuesRef.current[field.name] !== savedValues[field.name]))
    setUploadStates(uploadStatesRef.current)
    setSubmitError(null)
  }

  const getValidationErrors = (currentValues: FormValues) => {
    const nextErrors: FormErrors = { ...validateFields?.(currentValues) }

    for (const field of fields) {
      if (field.showWhen?.(currentValues) === false) {
        delete nextErrors[field.name]
        continue
      }
      const value = currentValues[field.name]

      if (
        field.required &&
        (value === undefined ||
          value === null ||
          (typeof value === 'string' && value.trim() === ''))
      ) {
        nextErrors[field.name] = `${field.label}을(를) 입력해 주세요.`
      }
    }

    return nextErrors
  }

  const validate = () => {
    const nextErrors = getValidationErrors(valuesRef.current)
    setErrors(nextErrors)

    const firstErrorField = fields.find(
      (field) => nextErrors[field.name],
    )

    if (firstErrorField) {
      window.requestAnimationFrame(() => {
        document
          .getElementById(`${generatedId}-${firstErrorField.name}`)
          ?.focus()
      })
    }

    return !Object.values(nextErrors).some(Boolean)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (disabled || submitLock.current) return
    if (hasPendingImage(valuesRef.current, uploadStatesRef.current)) {
      setSubmitError('선택한 이미지의 업로드를 완료하거나 선택을 취소한 뒤 저장해 주세요.')
      return
    }

    if (!validate()) {
      return
    }

    submitLock.current = true
    setIsSubmitting(true)
    setSubmitError(null)
    const snapshot = { ...valuesRef.current }
    const activeFields = fields.filter(field => field.showWhen?.(snapshot) !== false)
    const payload = cleanPayload(
      Object.fromEntries(
        activeFields.map((field) => [
          field.name,
          normalizeInputValue(
            field as AdminFieldConfig<CmsRecord>,
            snapshot[field.name],
          ),
        ]),
      ) as CmsMutationPayload,
    )

    try {
      for (const field of activeFields) {
        if (field.type !== 'image' || !field.uploadOnSave) continue
        const handle = stagedImages.current[field.name]
        if (handle) payload[field.name] = await handle.prepare()
        if (!mounted.current) return
        if (String(payload[field.name]).startsWith('blob:')) throw new Error('사진 업로드를 완료하지 못했습니다.')
      }
      const didSave = await onSubmit(payload)
      if (didSave) setSavedValues(snapshot)
    } catch {
      setSubmitError('저장에 실패했습니다. 입력 내용은 유지됩니다. 연결을 확인하고 다시 시도해 주세요.')
    } finally {
      submitLock.current = false
      setIsSubmitting(false)
    }
  }

  const renderField = (field: AdminFieldConfig<TRow>) => {
    if (!field.showWhen) return renderControl(field)
    // Retain the local file selection across toggles without validating hidden inputs.
    const hidden = !field.showWhen(values)
    return (
      <fieldset key={field.name} disabled={hidden} hidden={hidden}
        className={field.fullWidth || field.type === 'image' ? 'min-w-0 md:col-span-2' : 'min-w-0'}>
        {renderControl(field)}
      </fieldset>
    )
  }

  const renderControl = (field: AdminFieldConfig<TRow>) => {
    const value = values[field.name]
    const textFeedback = field.getTextFeedback?.(typeof value === 'string' ? value : '')
    const fieldId = `${generatedId}-${field.name}`
    const commonProps = {
      description: field.description,
      disabled: busy || field.readOnly,
      error: errors[field.name],
      id: fieldId,
      label: field.label,
      name: field.name,
      required: field.required,
    }

    if (field.type === 'custom') {
      return <div className={field.fullWidth ? 'md:col-span-2' : undefined} key={field.name}>
        <CustomField
          values={values}
          error={errors[field.name]}
          onChangeFields={(changes) => {
            for (const [name, next] of Object.entries(changes)) {
              if (next !== undefined && fields.some(item => item.name === name && !item.readOnly)) setValue(name, next)
            }
          }}
          disabled={Boolean(commonProps.disabled)}
          id={fieldId}
          onChange={next => setValue(field.name, next)}
          renderControl={field.renderControl}
          value={value}
        />
      </div>
    }

    if (field.type === 'textarea') {
      return (
        <div className="md:col-span-2" key={field.name}>
          <AdminTextarea
            {...commonProps}
            onChange={(event) => setValue(field.name, event.target.value)}
            placeholder={field.placeholder}
            rows={field.rows ?? 5}
            value={typeof value === 'string' ? value : ''}
          />
          {textFeedback ? <div className="mt-2 text-xs leading-5"><p className="text-text-muted">{textFeedback.count}</p>{textFeedback.warning ? <p className="text-state-error" role="status">{textFeedback.warning}</p> : null}</div> : null}
        </div>
      )
    }

    if (field.type === 'image' && field.uploadOnSave) {
      const original = initialValues[field.name]
      return (
        <StagedImageField
          key={field.name}
          id={fieldId}
          ref={handle => { stagedImages.current[field.name] = handle }}
          label={field.label}
          folder={field.folder ?? 'notices'}
          disabled={commonProps.disabled}
          original={typeof original === 'string' ? original : ''}
          value={typeof value === 'string' ? value : ''}
          onChange={next => setValue(field.name, next)}
        />
      )
    }

    if (field.type === 'image') {
      return (
        <div className="md:col-span-2" key={field.name}>
          <ImageUploader
            commitHint={field.uploadCommitHint}
            accept={field.accept}
            allowManualUrl={field.allowManualUrl}
            allowSvg={field.allowSvg}
            description={field.description}
            disabled={busy || field.readOnly}
            folder={field.folder ?? 'settings'}
            id={fieldId}
            label={field.label}
            maxSizeMb={field.maxSizeMb}
            onChange={(nextValue) => setValue(field.name, nextValue)}
            onUploadStateChange={(state) => updateUploadState(field.name, state)}
            required={field.required}
            value={typeof value === 'string' ? value : null}
          />
          {errors[field.name] ? (
            <p className="mt-2 text-sm text-state-error" role="alert">
              {errors[field.name]}
            </p>
          ) : null}
        </div>
      )
    }

    if (field.type === 'select') {
      return (
        <AdminSelect
          {...commonProps}
          key={field.name}
          onChange={(event) => setValue(field.name, event.target.value)}
          options={typeof value === 'string' && value && !field.options?.some(option => option.value === value)
            ? [{ label: `기존 값: ${value}`, value }, ...(field.options ?? [])]
            : field.options ?? []}
          value={typeof value === 'string' ? value : ''}
        />
      )
    }

    if (field.type === 'switch') {
      return (
        <AdminSwitch
          checked={Boolean(value)}
          description={field.description}
          disabled={busy || field.readOnly}
          id={fieldId}
          key={field.name}
          label={field.label}
          name={field.name}
          onChange={(checked) => setValue(field.name, checked)}
        />
      )
    }

    if (field.type === 'signature') {
      const signatureSrc = typeof value === 'string' ? value : ''

      return (
        <div className="md:col-span-2" key={field.name}>
          <div className="mb-2">
            <span className="text-sm font-semibold text-navy-deep">
              {field.label}
            </span>
            {field.description ? (
              <p className="mt-1 text-xs leading-5 text-text-muted">
                {field.description}
              </p>
            ) : null}
          </div>
          <div className="rounded-formal border border-line-default bg-bg-warm-white p-4">
            {signatureSrc && isSignaturePng(signatureSrc) ? (
              <img
                alt={`${field.label} 이미지`}
                className="h-32 w-full rounded-button border border-line-default bg-bg-ivory object-contain"
                src={signatureSrc}
              />
            ) : (
              <p className="rounded-button border border-dashed border-line-default bg-bg-ivory px-4 py-8 text-center text-sm text-text-muted">
                {signatureSrc ? '서명 형식을 확인할 수 없습니다. 원본 접수 자료를 확인해 주세요.' : '저장된 서명 이미지가 없습니다.'}
              </p>
            )}
          </div>
        </div>
      )
    }

    const input = (
      <AdminFormField
        {...commonProps}
        key={field.name}
        onChange={(event) =>
          setValue(
            field.name,
            field.type === 'number'
              ? event.target.value === ''
                ? ''
                : Number(event.target.value)
              : event.target.value,
          )
        }
        placeholder={field.placeholder}
        type={field.type}
        value={value === null || value === undefined ? '' : String(value)}
      />
    )
    if (!textFeedback) return field.fullWidth ? <div className="md:col-span-2" key={field.name}>{input}</div> : input
    return <div className={field.fullWidth ? 'md:col-span-2' : undefined} key={field.name}>
      {input}
      <div className="mt-2 text-xs leading-5"><p className="text-text-muted">{textFeedback.count}</p>{textFeedback.warning ? <p className="text-state-error" role="status">{textFeedback.warning}</p> : null}</div>
    </div>
  }

  const groups: Array<{ section?: string; fields: Array<AdminFieldConfig<TRow>> }> = []
  for (const field of fields) {
    const group = groups.at(-1)
    if (group && group.section === field.section) group.fields.push(field)
    else groups.push({ section: field.section, fields: [field] })
  }

  return (
    <form aria-busy={busy} className="space-y-5" onSubmit={handleSubmit}>
      {groups.map((group) => group.section ? (
        <fieldset className="admin-record-section" key={group.fields[0].name}>
          <legend>{group.section}</legend>
          <div className="grid gap-5 md:grid-cols-2">{group.fields.map(renderField)}</div>
        </fieldset>
      ) : <div className="grid gap-5 md:grid-cols-2" key={group.fields[0].name}>{group.fields.map(renderField)}</div>)}

      {hasPendingImages ? <p className="text-sm leading-6 text-text-muted" role="status">선택한 이미지의 업로드를 완료하거나 선택을 취소해야 저장할 수 있습니다.</p> : null}
      {submitError ? <p className="rounded-button bg-state-error/10 px-4 py-3 text-sm text-state-error" role="alert">{submitError}</p> : null}

      <div
        className={
          stickyActions
            ? 'admin-record-actions sticky bottom-0 z-10 -mx-4 flex flex-col gap-3 border-t border-line-default bg-bg-warm-white px-4 py-4 shadow-[0_-12px_24px_rgb(16_35_63/0.06)] sm:-mx-5 sm:flex-row sm:justify-end sm:px-5'
            : 'flex flex-col gap-3 border-t border-line-default pt-5 sm:flex-row sm:justify-end'
        }
      >
        {onCancel ? (
          <Button disabled={busy} onClick={onCancel} variant="secondary">
            취소
          </Button>
        ) : null}
        <Button disabled={busy || hasPendingImages} type="submit" variant="primary">
          {busy ? '저장 중…' : submitLabel}
        </Button>
      </div>
    </form>
  )
}
