import type { CSSProperties } from 'react'
import applicationTemplate from '../../../assets/join-print/application.webp'
import introductionTemplate from '../../../assets/join-print/introduction.webp'
import recommendationTemplate from '../../../assets/join-print/recommendation.webp'
import type { JoinApplicationPrintField, JoinApplicationPrintValues } from './joinApplicationOriginalSheetsFields'
import './join-application-original-sheets.css'

type Bounds = readonly [x: number, y: number, width: number, height: number]
type FieldPlacement = readonly [field: JoinApplicationPrintField, bounds: Bounds, style?: 'centered' | 'paragraph' | 'ruled' | 'replacement']

// The coordinates reference the full, uncropped 1240 × 1753 rendering of the A4 form.
const applicationFields: readonly FieldPlacement[] = [
  ['koreanName', [295, 321, 345, 36]],
  ['hanjaName', [295, 365, 345, 43]],
  ['englishName', [295, 415, 345, 40]],
  ['telephone', [747, 347, 414, 35]],
  ['applicantPhone', [661, 420, 201, 38]],
  ['guardianPhone', [873, 420, 285, 38]],
  ['address', [232, 464, 928, 44]],
  ['age', [232, 526, 253, 48]],
  ['religion', [874, 526, 282, 48]],
  ['email', [232, 591, 405, 49]],
  ['parentOccupation', [794, 591, 362, 49]],
  ['elementary', [820, 652, 340, 50]],
  ['middle', [820, 713, 340, 50]],
  ['high', [820, 774, 340, 50]],
  ['part', [232, 837, 702, 44]],
  ['awards', [235, 889, 698, 241], 'ruled'],
  ['applicantSignature', [1011, 1216, 91, 41], 'centered'],
  ['guardianSignature', [995, 1266, 106, 41], 'centered'],
]

const introductionFields: readonly FieldPlacement[] = [
  ['koreanName', [73, 210, 155, 58], 'centered'],
  ['birthDate', [243, 210, 167, 58], 'centered'],
  ['education', [424, 207, 227, 63], 'centered'],
  ['gender', [666, 210, 94, 58], 'centered'],
  ['applicantPhone', [355, 290, 196, 48]],
  ['guardianPhone', [663, 290, 475, 48]],
  ['experience', [98, 400, 1035, 366], 'paragraph'],
  ['motivation', [98, 836, 1035, 366], 'paragraph'],
  ['vision', [98, 1276, 1035, 364], 'paragraph'],
]

const recommendationFields: readonly FieldPlacement[] = [
  ['recommendedName', [332, 321, 745, 49]],
  ['recommendationSchool', [332, 376, 200, 46]],
  ['recommendationGrade', [621, 376, 88, 46]],
  ['recommendationClass', [804, 376, 92, 46]],
  ['recommendationReason', [230, 644, 829, 409], 'paragraph'],
  ['recommender', [701, 1174, 282, 46]],
]

const voiceMarkers: readonly [matcher: RegExp, bounds: Bounds][] = [
  [/소프라노|soprano/i, [877, 226, 16, 27]],
  [/알토|alto/i, [950, 226, 16, 27]],
  [/테너|tenor/i, [1026, 226, 16, 27]],
  [/베이스|bass/i, [1118, 226, 16, 27]],
]

const recommendationDateBounds = [[802, 1070, 23, 45], [858, 1070, 75, 45], [976, 1070, 75, 45]] as const
const applicationDateBounds = [[847, 1168, 63, 42], [972, 1168, 61, 42], [1089, 1168, 55, 42]] as const

const recommendationPrintedSuffix: Partial<Record<keyof JoinApplicationPrintValues, RegExp>> = {
  recommendationSchool: /\s*학교$/,
  recommendationGrade: /\s*학년$/,
  recommendationClass: /\s*반$/,
}

function placeOnSheet([x, y, width, height]: Bounds): CSSProperties {
  return {
    left: `${100 * x / 1240}%`,
    top: `${100 * y / 1753}%`,
    width: `${100 * width / 1240}%`,
    height: `${100 * height / 1753}%`,
  }
}

function PrintFieldValue({ placement: [field, bounds, alignment], value }: {
  placement: FieldPlacement
  value: string
}) {
  return (
    <span
      className={['join-application-original-sheet__value', alignment && `join-application-original-sheet__value--${alignment}`].filter(Boolean).join(' ')}
      data-field={field}
      style={placeOnSheet(bounds)}
    >
      {value}
    </span>
  )
}

function PrintDate({ field, bounds, value }: {
  field: 'date' | 'recommendationDate'
  bounds: readonly [Bounds, Bounds, Bounds]
  value: string
}) {
  const parts = /^(\d{4})[-./\s]+(\d{1,2})[-./\s]+(\d{1,2})\.?$/.exec(value.trim())

  if (!parts) {
    return <PrintFieldValue placement={[field, bounds[0], 'centered']} value={value} />
  }

  const [, year, month, day] = parts
  const replacePrintedYear = field === 'recommendationDate' && !year.startsWith('202')
  const displayedYear = field === 'recommendationDate' && !replacePrintedYear ? year.slice(3) : year
  const yearBounds = replacePrintedYear ? [748, 1070, 75, 45] as const : bounds[0]

  return (
    <>
      <PrintFieldValue placement={[field, yearBounds, replacePrintedYear ? 'replacement' : 'centered']} value={displayedYear} />
      <PrintFieldValue placement={[field, bounds[1], 'centered']} value={month} />
      <PrintFieldValue placement={[field, bounds[2], 'centered']} value={day} />
    </>
  )
}

function PrintMarker({ bounds }: { bounds: Bounds }) {
  return <span className="join-application-original-sheet__marker" aria-hidden="true" style={placeOnSheet(bounds)}>✓</span>
}

export function JoinApplicationOriginalSheets({ values, photoUrl, pageIndex }: {
  values: JoinApplicationPrintValues
  photoUrl?: string | null
  pageIndex?: number
}) {
  const examNumber = /^(\d{4})(?:\s*[-–]\s*|\s+)?(.*)$/.exec(values.examNumber.trim())
  const examYear = examNumber?.[1]
  const printGender = /^(남|남성|남자|male|m)$/i.test(values.gender.trim())
    ? 'male'
    : /^(여|여성|여자|female|f)$/i.test(values.gender.trim()) ? 'female' : null
  return (
    <div className="join-application-original-sheets">
      {(pageIndex === undefined || pageIndex === 0) ? <section className="join-application-original-sheet" aria-label="응시원서">
        <img className="join-application-original-sheet__template" alt="응시원서 원본 양식" src={applicationTemplate} />
        {examYear?.startsWith('202') && <PrintFieldValue placement={['examNumber', [272, 262, 18, 37], 'centered']} value={examYear.slice(3)} />}
        {examYear && !examYear.startsWith('202') && <PrintFieldValue placement={['examNumber', [221, 262, 65, 37], 'replacement']} value={examYear} />}
        <PrintFieldValue placement={['examNumber', [306, 262, 80, 37], 'centered']} value={examNumber?.[2] ?? values.examNumber} />
        {applicationFields.map((placement) => <PrintFieldValue key={placement[0]} placement={placement} value={values[placement[0]]} />)}
        {printGender === 'male' && <PrintMarker bounds={[648, 536, 17, 27]} />}
        {printGender === 'female' && <PrintMarker bounds={[716, 536, 17, 27]} />}
        {!printGender && values.gender && <PrintFieldValue placement={['gender', [744, 525, 38, 47], 'centered']} value={values.gender} />}
        <PrintDate field="date" bounds={applicationDateBounds} value={values.date} />
        {photoUrl && (
          <img className="join-application-original-sheet__photo" alt="지원자 사진" src={photoUrl} style={placeOnSheet([945, 830, 227, 303])} />
        )}
      </section> : null}
      {(pageIndex === undefined || pageIndex === 1) ? <section className="join-application-original-sheet" aria-label="자기소개서">
        <img className="join-application-original-sheet__template" alt="자기소개서 원본 양식" src={introductionTemplate} />
        {introductionFields.map((placement) => <PrintFieldValue key={placement[0]} placement={placement} value={values[placement[0]]} />)}
        {voiceMarkers.map(([matcher, bounds]) => matcher.test(values.part) && <PrintMarker key={matcher.source} bounds={bounds} />)}
      </section> : null}
      {(pageIndex === undefined || pageIndex === 2) ? <section className="join-application-original-sheet" aria-label="추천서">
        <img className="join-application-original-sheet__template" alt="추천서 원본 양식" src={recommendationTemplate} />
        {recommendationFields.map((placement) => {
          const key = placement[0]
          const suffix = recommendationPrintedSuffix[key]
          return <PrintFieldValue key={key} placement={placement} value={suffix ? values[key].replace(suffix, '') : values[key]} />
        })}
        <PrintDate field="recommendationDate" bounds={recommendationDateBounds} value={values.recommendationDate} />
      </section> : null}
    </div>
  )
}
