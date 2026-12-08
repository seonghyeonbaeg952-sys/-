import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { crc32, deflateSync } from 'node:zlib'
import { createServer } from 'vite'
const vite = await createServer({ configFile: false, appType: 'custom', logLevel: 'silent', server: { middlewareMode: true } })
after(() => vite.close())
let model
try { model = await vite.ssrLoadModule('/src/components/join/joinApplicationModel.ts') } catch { /* RED: module not created yet */ }
const values = { ...model.createInitialJoinApplicationValues(), applicant_name: '테스트', birth_date: '2010-01-01', school: '테스트학교', school_level: 'high', grade: '2학년', gender: 'not_specified', applicant_phone: '010-1234-5678', guardian_phone: '02-123-4567', desired_parts: ['alto', 'soprano', 'alto'], motivation: '합창에 참여하고 싶습니다.', privacy_agreed: true, photo_file: new File(['fixture'], '사진.jpg', { type: 'image/jpeg' }) }
const now = new Date('2026-09-08T00:00:00Z')
test('school, grade and gender use separate required fields; applicants need a photo and may omit the recommendation', () => {
  const errors = model.validateJoinApplicationValues(model.createInitialJoinApplicationValues(), now)
  assert.deepEqual(Object.keys(errors).sort(), ['applicant_name','birth_date','school','school_level','grade','gender','applicant_phone','guardian_phone','desired_parts','motivation','privacy_agreed','photo_file'].sort())
  assert.deepEqual(model.validateJoinApplicationValues({ ...values, photo_file: null }, now), { photo_file: '지원자 사진을 첨부해 주세요.' })
  assert.deepEqual(model.validateJoinApplicationValues(values, now), {})
})
test('paper-form answers are optional and the localized review includes only entered supported values', () => {
  assert.deepEqual(model.createInitialJoinApplicationValues().paper_fields, {})
  const paper = { englishName: '  Sample Applicant  ', email: 'sample@example.com', vision: '  ', recommendationDate: '2026-09-07', religion: 'do not use' }
  assert.deepEqual(model.validateJoinApplicationValues({ ...values, paper_fields: paper }, now), {})
  assert.deepEqual(model.getJoinApplicationPaperReview(paper, 'en'), [
    ['Name in English', 'Sample Applicant'], ['Email address', 'sample@example.com'], ['Date of recommendation', '2026-09-07'],
  ])
  assert.deepEqual(model.getJoinApplicationPaperReview(undefined, 'ko'), [])
  assert.deepEqual(model.getJoinApplicationPaperReview({ englishName: 'Sample Applicant' }, 'ko'), [['성명 (영문)', 'Sample Applicant']])
})
test('paper-form answers validate format and individual field length only when supplied', () => {
  const paper_fields = { email: 'invalid-address', telephone: 'abcdefg', recommendationDate: '2026-02-30', address: 'a'.repeat(251) }
  assert.deepEqual(Object.keys(model.validateJoinApplicationValues({ ...values, paper_fields }, now)).sort(), ['address', 'email', 'recommendationDate', 'telephone'])
})
test('optional religion consent opens at the applicant’s 14th birthday in Seoul', () => {
  const before = new Date('2026-09-07T14:59:59.999Z')
  const birthday = new Date('2026-09-07T15:00:00.000Z')
  assert.equal(model.canProvideJoinApplicationReligion('2012-09-08', before), false)
  assert.equal(model.canProvideJoinApplicationReligion('2012-09-08', birthday), true)
  assert.equal(model.canProvideJoinApplicationReligion('2012-09-08', null), false)
  assert.equal(model.canProvideJoinApplicationReligion('2013-02-29', birthday), false)
  assert.equal(model.canProvideJoinApplicationReligion('2012-02-29', new Date('2026-02-28T14:59:59.999Z')), false)
  assert.equal(model.canProvideJoinApplicationReligion('2012-02-29', new Date('2026-02-28T15:00:00.000Z')), true)
})
test('optional religion is trimmed for review only when consent and age checks pass', () => {
  assert.equal(model.createInitialJoinApplicationValues().religion, '')
  assert.equal(model.createInitialJoinApplicationValues().religion_agreed, false)
  assert.equal(model.getJoinApplicationReligion({ ...values, religion_agreed: false, religion: '표시하지 않음' }, now), null)
  assert.equal(model.getJoinApplicationReligion({ ...values, religion_agreed: true, religion: '  ' }, now), null)
  assert.equal(model.getJoinApplicationReligion({ ...values, religion_agreed: true, religion: '  테스트 종교  ' }, now), '테스트 종교')
  assert.equal(model.getJoinApplicationReligion({ ...values, birth_date: '2020-01-01', religion_agreed: true, religion: '표시하지 않음' }, now), null)
  assert.ok(model.validateJoinApplicationValues({ ...values, religion_agreed: true, religion: '종'.repeat(101) }, now).religion)
  assert.deepEqual(model.validateJoinApplicationValues({ ...values, religion_agreed: false, religion: '종'.repeat(101) }, now), {})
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
test('department belongs only to a university and is optional', () => {
  const build = values => model.buildJoinApplicationPayload(values, 'guide', 'request')
  assert.equal(build({ ...values, department: '음악학과' }).p_department, null)
  assert.equal(build({ ...values, school_level: 'university', department: ' 음악학과 ' }).p_department, '음악학과')
  assert.deepEqual(model.validateJoinApplicationValues({ ...values, school_level: 'university' }, now), {})
  assert.ok(model.validateJoinApplicationValues({ ...values, school_level: 'university', department: 'a'.repeat(121) }, now).department)
})
test('file validation gives per-field guidance for format, empty, and oversized selections', () => {
  assert.equal(model.getJoinApplicationFileError(new File(['data'], '사진.JPG', { type: 'image/jpeg' }), 'photo'), undefined)
  assert.equal(model.getJoinApplicationFileError(new File(['data'], '추천서.pdf'), 'recommendation'), undefined)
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
