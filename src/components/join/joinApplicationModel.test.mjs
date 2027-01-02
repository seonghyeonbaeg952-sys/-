import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { crc32, deflateSync } from 'node:zlib'
import { createServer } from 'vite'
const vite = await createServer({ configFile: false, appType: 'custom', logLevel: 'silent', server: { middlewareMode: true } })
after(() => vite.close())
const model = await vite.ssrLoadModule('/src/components/join/joinApplicationModel.ts')
test('English membership enquiries and paper-form errors use complete English messages', async () => {
  const { translateEnglish } = await vite.ssrLoadModule('/src/features/sample-language/englishRegistry.ts')
  const enquiry = translateEnglish('서울모테트음악재단에 입단 문의하기', 'join.foundationInquiry')
  assert.match(enquiry, /Seoul Motet Music Foundation/)
  assert.doesNotMatch(enquiry, /[가-힣]/)
  assert.match(translateEnglish('추가 작성 항목의 내용을 확인해 주세요.'), /check the additional fields/)
})

const requiredPaperFields = {
  telephone: '02-123-4567', address: '예시 주소', email: 'sample@example.invalid', parentOccupation: '예시 직업',
  elementary: '예시 초등학교', middle: '예시 중학교', high: '예시 고등학교', awards: '해당 없음',
  applicantSignature: '테스트 지원자', guardianSignature: '테스트 보호자',
  experience: '합창 활동', vision: '음악가',
}
const recommendationFields = {
  recommendedName: '테스트 지원자', recommendationSchool: '예시 고등학교',
  recommendationGrade: '2', recommendationClass: '1', recommendationReason: '예시 추천 내용',
  recommendationDate: '2026-09-07', recommender: '테스트 추천인',
}
const paperFields = { ...requiredPaperFields, ...recommendationFields }
const values = {
  ...model.createInitialJoinApplicationValues(),
  applicant_name: '테스트', birth_date: '2010-01-01', school: '테스트학교', school_level: 'high', grade: '2학년',
  gender: 'not_specified', applicant_phone: '010-1234-5678', guardian_phone: '02-123-4567',
  desired_parts: ['alto', 'soprano', 'alto'], motivation: '합창에 참여하고 싶습니다.', privacy_agreed: true,
  photo_file: new File(['fixture'], '사진.jpg', { type: 'image/jpeg' }),
  recommendation_file: new File(['%PDF-fixture'], '추천서.pdf', { type: 'application/pdf' }),
  paper_fields: paperFields, religion_agreed: true, religion: '무교',
}
const now = new Date('2026-09-08T00:00:00Z')
test('the application requires a portrait photo and the core applicant details', () => {
  const errors = model.validateJoinApplicationValues(model.createInitialJoinApplicationValues(), now)
  assert.deepEqual(Object.keys(errors).sort(), [
    'applicant_name', 'birth_date', 'school', 'school_level', 'grade', 'gender', 'applicant_phone', 'guardian_phone',
    'desired_parts', 'motivation', 'privacy_agreed', 'photo_file', ...Object.keys(requiredPaperFields),
  ].sort())
  assert.deepEqual(model.validateJoinApplicationValues({ ...values, photo_file: null }, now), { photo_file: '지원자 사진을 첨부해 주세요.' })
  assert.deepEqual(model.validateJoinApplicationValues(values, now), {})
})
test('the recommendation PDF and details are independently optional and file checks still apply', () => {
  const withoutLetter = { ...values, paper_fields: requiredPaperFields, recommendation_file: null }
  assert.deepEqual(model.validateJoinApplicationValues(withoutLetter, now), {})
  assert.deepEqual(model.validateJoinApplicationValues({ ...withoutLetter, recommendation_file: values.recommendation_file }, now), {})
  assert.deepEqual(model.validateJoinApplicationValues({ ...withoutLetter, paper_fields: paperFields }, now), {})
  assert.deepEqual(model.validateJoinApplicationValues({
    ...withoutLetter, paper_fields: { ...requiredPaperFields, recommender: recommendationFields.recommender },
  }, now), {})
  assert.deepEqual(model.validateJoinApplicationValues({ ...withoutLetter, recommendation_file: values.photo_file }, now), {
    recommendation_file: '추천서는 PDF 파일을 선택해 주세요.',
  })
  assert.deepEqual(model.validateJoinApplicationValues({ ...withoutLetter, photo_file: null }, now), {
    photo_file: '지원자 사진을 첨부해 주세요.',
  })
})
test('required paper answers reject missing, empty and whitespace values while optional answers may be blank', () => {
  assert.deepEqual(model.createInitialJoinApplicationValues().paper_fields, {})
  const keys = Object.keys(requiredPaperFields)
  assert.equal(keys.length, 12)
  assert.deepEqual(Object.keys(model.validateJoinApplicationValues({ ...values, paper_fields: undefined }, now)).sort(), keys.sort())
  for (const key of keys) {
    for (const blank of [undefined, '', ' \t\n ']) {
      const paper_fields = { ...paperFields, [key]: blank }
      const errors = model.validateJoinApplicationValues({ ...values, paper_fields }, now)
      assert.deepEqual(Object.keys(errors), [key])
      assert.ok(errors[key]?.trim(), key)
    }
  }
  for (const key of ['hanjaName', 'englishName', ...Object.keys(recommendationFields)]) {
    const paper_fields = { ...paperFields, [key]: '  ' }
    assert.deepEqual(model.validateJoinApplicationValues({ ...values, paper_fields }, now), {})
    paper_fields[key] = 'a'.repeat(key === 'hanjaName' || key === 'englishName' ? 101 : 5001)
    assert.ok(model.validateJoinApplicationValues({ ...values, paper_fields }, now)[key])
  }
})
test('the localized review includes only entered supported values', () => {
  const paper = { englishName: '  Sample Applicant  ', email: 'sample@example.com', vision: '  ', recommendationDate: '2026-09-07', religion: 'do not use' }
  assert.deepEqual(model.getJoinApplicationPaperReview(paper, 'en'), [
    ['Name in English', 'Sample Applicant'], ['Email address', 'sample@example.com'], ['Date of recommendation', '2026-09-07'],
  ])
  assert.deepEqual(model.getJoinApplicationPaperReview(undefined, 'ko'), [])
  assert.deepEqual(model.getJoinApplicationPaperReview({ englishName: 'Sample Applicant' }, 'ko'), [['성명 (영문)', 'Sample Applicant']])
})
test('paper-form answers retain format and individual length checks', () => {
  const paper_fields = { ...paperFields, email: 'invalid-address', telephone: 'abcdefg', recommendationDate: '2026-02-30', address: 'a'.repeat(251) }
  assert.deepEqual(Object.keys(model.validateJoinApplicationValues({ ...values, paper_fields }, now)).sort(), ['address', 'email', 'recommendationDate', 'telephone'])
})
test('the religion choice becomes required at the applicant’s 14th birthday in Seoul', () => {
  const before = new Date('2026-09-07T14:59:59.999Z')
  const birthday = new Date('2026-09-07T15:00:00.000Z')
  assert.equal(model.canProvideJoinApplicationReligion('2012-09-08', before), false)
  assert.equal(model.canProvideJoinApplicationReligion('2012-09-08', birthday), true)
  const pending = { ...values, birth_date: '2012-09-08', religion_agreed: null }
  assert.deepEqual(model.validateJoinApplicationValues(pending, before), {})
  assert.deepEqual(Object.keys(model.validateJoinApplicationValues(pending, birthday)), ['religion_agreed'])
  assert.equal(model.canProvideJoinApplicationReligion('2012-09-08', null), false)
  assert.equal(model.canProvideJoinApplicationReligion('2013-02-29', birthday), false)
  assert.equal(model.canProvideJoinApplicationReligion('2012-02-29', new Date('2026-02-28T14:59:59.999Z')), false)
  assert.equal(model.canProvideJoinApplicationReligion('2012-02-29', new Date('2026-02-28T15:00:00.000Z')), true)
})
test('applicants aged 14 and above need explicit consent and a nonblank answer, including no religion', () => {
  assert.equal(model.createInitialJoinApplicationValues().religion, '')
  assert.equal(model.createInitialJoinApplicationValues().religion_agreed, null)
  for (const religion_agreed of [null, undefined, false]) {
    assert.deepEqual(Object.keys(model.validateJoinApplicationValues({ ...values, religion_agreed }, now)), ['religion_agreed'])
  }
  for (const religion of [undefined, '', '  ']) {
    assert.deepEqual(Object.keys(model.validateJoinApplicationValues({ ...values, religion_agreed: true, religion }, now)), ['religion'])
  }
  assert.deepEqual(model.validateJoinApplicationValues({ ...values, religion_agreed: true, religion: '종'.repeat(100) }, now), {})
  assert.deepEqual(model.validateJoinApplicationValues({ ...values, religion_agreed: false, religion: '' }, now), {
    religion_agreed: '종교 정보 수집 및 이용에 별도로 동의해 주세요.',
  })
  assert.deepEqual(model.validateJoinApplicationValues({ ...values, religion: '무교' }, now), {})
})
test('religion is trimmed for review only when consent and age checks pass', () => {
  assert.equal(model.getJoinApplicationReligion({ ...values, religion_agreed: false, religion: '표시하지 않음' }, now), null)
  assert.equal(model.getJoinApplicationReligion({ ...values, religion_agreed: true, religion: '  ' }, now), null)
  assert.equal(model.getJoinApplicationReligion({ ...values, religion_agreed: true, religion: '  테스트 종교  ' }, now), '테스트 종교')
  assert.equal(model.getJoinApplicationReligion({ ...values, birth_date: '2020-01-01', religion_agreed: true, religion: '표시하지 않음' }, now), null)
  assert.ok(model.validateJoinApplicationValues({ ...values, religion_agreed: true, religion: '종'.repeat(101) }, now).religion)
})
test('malformed/future birthdays, unsupported parts, malformed phone numbers and oversize copy are rejected', () => {
  for (const birth_date of ['2026-02-29', '2099-01-01', '10.1.1']) assert.ok(model.validateJoinApplicationValues({ ...values, birth_date }, now).birth_date)
  assert.ok(model.validateJoinApplicationValues({ ...values, desired_parts: ['admin'] }, now).desired_parts)
  assert.ok(model.validateJoinApplicationValues({ ...values, guardian_phone: 'abc123456789' }, now).guardian_phone)
  assert.ok(model.validateJoinApplicationValues({ ...values, motivation: 'a'.repeat(5001) }, now).motivation)
})
test('the RPC payload includes separate answers, deduplicated parts and stable submission identity', () => {
  const payload = model.buildJoinApplicationPayload(values, '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002')
  assert.deepEqual(payload.p_desired_parts, ['soprano','alto'])
  assert.equal(payload.p_applicant_phone, '01012345678')
  assert.equal(payload.p_guardian_phone, '021234567')
  assert.equal(payload.p_privacy_agreed, true)
  assert.equal(payload.p_submission_id, '00000000-0000-4000-8000-000000000002')
  assert.equal(payload.p_school, '테스트학교')
  assert.equal(payload.p_grade, '2학년')
  assert.equal(payload.p_gender, 'not_specified')
  assert.equal(payload.p_department, null)
  assert.equal(Object.hasOwn(payload, 'photo_file'), false)
})
test('university applications alone require a department', () => {
  const build = values => model.buildJoinApplicationPayload(values, 'guide', 'request')
  assert.equal(build({ ...values, department: '음악학과' }).p_department, null)
  assert.equal(build({ ...values, school_level: 'university', department: ' 음악학과 ' }).p_department, '음악학과')
  for (const department of ['', '  ']) {
    assert.deepEqual(Object.keys(model.validateJoinApplicationValues({ ...values, school_level: 'university', department }, now)), ['department'])
  }
  assert.deepEqual(model.validateJoinApplicationValues({ ...values, school_level: 'university', department: '음악학과' }, now), {})
  for (const school_level of ['elementary', 'middle', 'high', 'other']) {
    assert.deepEqual(model.validateJoinApplicationValues({ ...values, school_level }, now), {})
  }
  assert.ok(model.validateJoinApplicationValues({ ...values, school_level: 'university', department: 'a'.repeat(121) }, now).department)
})
test('file validation gives per-field guidance for format, empty, and oversized selections', () => {
  assert.equal(model.getJoinApplicationFileError(new File(['data'], '사진.JPG', { type: 'image/jpeg' }), 'photo'), undefined)
  assert.equal(model.getJoinApplicationFileError(new File(['data'], '추천서.pdf'), 'recommendation'), undefined)
  assert.match(model.getJoinApplicationFileError(new File(['data'], '추천서.png', { type: 'image/png' }), 'recommendation'), /PDF/)
  assert.match(model.getJoinApplicationFileError(new File(['data'], '추천서.pdf', { type: 'image/png' }), 'recommendation'), /PDF/)
  assert.match(model.getJoinApplicationFileError(new File(['data'], '사진.png', { type: 'text/html' }), 'photo'), /JPG 또는 PNG/)
  assert.match(model.getJoinApplicationFileError(new File([], '추천서.pdf'), 'recommendation'), /3MB/)
  assert.match(model.getJoinApplicationFileError(new File([new Uint8Array(2 * 1024 * 1024 + 1)], '사진.png'), 'photo'), /2MB/)
})

function syntheticPng(width, height) {
  function chunk(name, bytes) {
    const contents = Buffer.concat([Buffer.from(name), bytes])
    const encoded = Buffer.alloc(bytes.length + 12)
    encoded.writeUInt32BE(bytes.length)
    contents.copy(encoded, 4)
    encoded.writeUInt32BE(crc32(contents), encoded.length - 4)
    return encoded
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  return new File([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc((width * 3 + 1) * height))),
    chunk('IEND', Buffer.alloc(0)),
  ], '합성사진.png', { type: 'image/png' })
}

test('portrait preparation accepts a synthetic 3:4 PNG and rejects a square PNG before drawing', async t => {
  const canvas = { width: 0, height: 0, getContext: () => ({ fillRect() {}, drawImage() {} }) }
  canvas.toBlob = (callback, type) => callback(new Blob(['fixture-encoded'], { type }))
  let canvasCreations = 0
  const originalImage = globalThis.Image
  const originalDocument = globalThis.document
  globalThis.Image = class {
    async decode() {
      const bytes = Buffer.from(await (await fetch(this.src)).arrayBuffer())
      assert.equal(bytes.toString('ascii', 12, 16), 'IHDR')
      this.naturalWidth = bytes.readUInt32BE(16)
      this.naturalHeight = bytes.readUInt32BE(20)
    }
  }
  globalThis.document = { createElement(tag) { assert.equal(tag, 'canvas'); canvasCreations += 1; return canvas } }
  t.after(() => {
    if (originalImage) globalThis.Image = originalImage
    else delete globalThis.Image
    if (originalDocument) globalThis.document = originalDocument
    else delete globalThis.document
  })

  const portrait = await model.prepareJoinApplicationPortraitPhoto(syntheticPng(120, 160))
  assert.equal(portrait.file.type, 'image/jpeg')
  assert.equal(portrait.file.name, '합성사진.jpg')
  assert.deepEqual([canvas.width, canvas.height], [120, 160])
  assert.deepEqual(model.validateJoinApplicationValues({ ...values, photo_file: portrait.file }, now), {})

  const nearbyPortrait = await model.prepareJoinApplicationPortraitPhoto(syntheticPng(121, 160))
  assert.equal(nearbyPortrait.file.type, 'image/jpeg')
  assert.deepEqual([canvas.width, canvas.height], [120, 160])

  const square = await model.prepareJoinApplicationPortraitPhoto(syntheticPng(120, 120))
  assert.match(square.error, /가로 3, 세로 4/)
  assert.equal(canvasCreations, 2)
})

test('the English review localizes school answers without changing the printed value', () => {
  const fields = { elementary: '2023년 Seoul Elementary School 6학년 졸업', middle: '재학', high: '해당 없음' }
  assert.deepEqual(model.getJoinApplicationPaperReview(fields, 'en').map(([, value]) => value),
    ['2023 · Seoul Elementary School · Grade 6 · Graduated', 'Enrolled', 'Not applicable'])
  assert.deepEqual(model.getJoinApplicationPaperReview(fields, 'ko').map(([, value]) => value), Object.values(fields))
})
