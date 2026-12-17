import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import test, { after } from 'node:test'

import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const projectRoot = new URL('../../../', import.meta.url)
const exactParagraphOne =
  '2014년 서울모테트음악재단 설립과 함께 창단된 서울모테트청소년합창단을 지도하고 있는 지휘자 김형수는 지난 35년 동안 서울모테트합창단(프로단체) 단원 겸 수석 부지휘자로 활동해 왔으며  특별히 미래 사회와 음악계를 이끌어 갈 다음 세대를 위한 창조적인 대한으로 모테트 음악재단 산하에 설립된 청소년 아카데미와 청소년합창단을 교육하고 있다.'
const exactParagraphTwo =
  '학부에서는 성악을, 대학원에서 지휘(합창)를 공부하였고 Midwest University 교회음악 박사과정을 취득했다. 또한 교회음악의 성경적 이해와 연구를 위해 신대원에서 신학(M.Div)을 졸업하고 해오름교회, 길교회 음악목사를 역임하였으며, 침신대학교, 남부대학교대학원, 동양대학교, 백석문화대학, 남부대학교 대학원에서 강사를 역임하였다.'

const vite = await createServer({
  appType: 'custom',
  configFile: false,
  logLevel: 'silent',
  root: process.cwd(),
  server: { middlewareMode: true },
})

const { ConductorProfileDocument } = await vite.ssrLoadModule(
  '/src/components/about/ConductorProfileDocument.tsx',
)
const { SampleLanguageContext } = await vite.ssrLoadModule('/src/features/sample-language/useSampleLanguage.ts')
const { translateEnglish } = await vite.ssrLoadModule('/src/features/sample-language/englishRegistry.ts')

after(async () => {
  await vite.close()
})

function render(person = null) {
  return renderToStaticMarkup(
    React.createElement(ConductorProfileDocument, { person }),
  )
}

function renderEnglish(person = null) {
  return renderToStaticMarkup(React.createElement(SampleLanguageContext, { value: {
    enabled: true, language: 'en', setLanguage() {}, translate: translateEnglish,
    translateData: value => value, translateHome: value => value, href: href => href,
  } }, React.createElement(ConductorProfileDocument, { person })))
}

test('sample English translates known fallback biography and roles while retaining both approved images', () => {
  const html = renderEnglish()
  assert.ok(html.includes('Dr. Hyung-Su Kim'))
  assert.ok(html.includes('Artistic Director'))
  assert.ok(html.includes('Executive director, Seoul Motet Music Foundation'))
  assert.match(html, /<h2[^>]*>Dr\. Hyung-Su Kim<\/h2>/)
  assert.match(html, /src="\/images\/about\/conductor\/kim-hyung-su-profile.jpg"/)
  assert.match(html, /src="\/images\/about\/conductor\/smyc-performance-2026.jpg"/)
})

test('the published English identity uses the requested name and artistic title without changing CMS biography', () => {
  const person = {
    name: 'Kim Hyung-su',
    profile_summary: 'Professor Kim teaches choral conducting and serves as a music director.',
    current_roles: 'Professor of choral conducting\nMusic Director, approved ensemble',
  }
  const before = JSON.stringify(person)
  const html = renderEnglish(person)
  assert.match(html, /<h2[^>]*>Dr\. Hyung-Su Kim<\/h2>/)
  assert.ok(html.includes('Artistic Director · Conductor'))
  assert.ok(html.includes(person.profile_summary))
  assert.ok(html.includes('Professor of choral conducting'))
  assert.ok(html.includes('Music Director, approved ensemble'))
  assert.equal(JSON.stringify(person), before)
})

test('the previously published English biography retains the requested artistic and professor titles', () => {
  const html = renderEnglish({
    name: 'Kim Hyung-su',
    profile_summary: "Conductor Kim Hyung-su leads Seoul Motet Youth Choir, founded in 2014 alongside Seoul Motet Music Foundation. For 35 years he has been a member and principal associate conductor of the professional Seoul Motet Choir. He also teaches at the foundation's Youth Academy and Youth Choir.",
    current_roles: 'Conductor, Seoul Motet Youth Choir\nLecturer in music (conducting), Baekseok Arts Graduate School',
  })
  assert.ok(html.includes('Artistic Director and Conductor Dr. Hyung-Su Kim'))
  assert.ok(html.includes('Professor of music (conducting), Baekseok Arts Graduate School'))
})

test('sample English keeps unknown CMS wording and names without inventing an English identity', () => {
  const person = { name: '확인 전 이름', profile_summary: '새 지휘자의 승인 전 약력', current_roles: '현재 역할 원문', photo_url: '/images/profile-fixture.jpg' }
  const before = JSON.stringify(person)
  const html = renderEnglish(person)
  assert.match(html, /<h2 lang="ko">확인 전 이름<\/h2>/)
  assert.match(html, /<p lang="ko">새 지휘자의 승인 전 약력<\/p>/)
  assert.match(html, /<li lang="ko">현재 역할 원문<\/li>/)
  assert.doesNotMatch(html, /KIM HYUNG-SU|2014 — PRESENT/)
  assert.ok(html.includes('/images/profile-fixture.jpg'))
  assert.equal(JSON.stringify(person), before)
})

test('sample English never assigns the default conductor biography or portrait to a different person', () => {
  const html = renderEnglish({ name: '다른 지휘자' })
  assert.ok(html.includes('No public biography is available.'))
  assert.ok(html.includes('No public information about current roles is available.'))
  assert.doesNotMatch(html, /Kim Hyung-su|KIM HYUNG-SU|kim-hyung-su-profile|Executive director|2014 — PRESENT/)
})

test('a different Korean conductor keeps their own role without borrowing the default identity', () => {
  const html = render({ name: '새 지휘자', role: '음악감독' })
  assert.match(html, /<h2[^>]*>새 지휘자<\/h2>/)
  assert.ok(html.includes('음악감독'))
  assert.doesNotMatch(html, /Dr\. Hyung-Su Kim|Artistic Director|2014 — PRESENT|kim-hyung-su-profile|지난 35년/)
})

test('CMS 내용이 없으면 승인된 두 문단을 글자 그대로 표시한다', () => {
  const markup = render()

  assert.ok(markup.includes(exactParagraphOne))
  assert.ok(markup.includes(exactParagraphTwo))
  assert.ok(markup.includes('Dr. Hyung-Su Kim'))
})

test('단일 프로필 섹션에 프로필과 합창단 사진만 한 장씩 표시한다', () => {
  const markup = render()

  assert.equal(markup.match(/<section\b/g)?.length ?? 0, 1)
  assert.equal(markup.match(/<img\b/g)?.length ?? 0, 2)
  assert.doesNotMatch(markup, /conductor-profile__education/)
  assert.doesNotMatch(markup, /conductor-profile__experience/)
  assert.doesNotMatch(markup, /conductor-profile__signature/)
})

test('기본 프로필과 공연 사진은 승인된 로컬 원본을 사용한다', async () => {
  const markup = render()
  const assets = [
    '/images/about/conductor/kim-hyung-su-profile.jpg',
    '/images/about/conductor/smyc-performance-2026.jpg',
  ]

  for (const asset of assets) {
    assert.ok(markup.includes(`src="${asset}"`))
    await access(new URL(`public${asset}`, projectRoot))
  }
})

test('CMS 프로필 본문과 현재 역할 및 이미지가 기본값보다 우선한다', () => {
  const markup = render({
    activity_images:
      'https://cdn.example.com/performance.jpg | 서울모테트청소년합창단 연주 사진 | 2026 정기연주회',
    bio: '호환용 약력',
    current_roles: '서울모테트청소년합창단 지휘자\n서울모테트음악재단 상임이사',
    name: '김형수',
    photo_url: 'https://cdn.example.com/profile.jpg',
    profile_image_alt: '김형수 지휘자 공식 프로필',
    profile_summary: 'CMS 첫 문단\n\nCMS 둘째 문단',
    role: '지휘자',
  })

  assert.ok(markup.includes('CMS 첫 문단'))
  assert.ok(markup.includes('CMS 둘째 문단'))
  assert.doesNotMatch(markup, /호환용 약력/)
  assert.ok(markup.includes('서울모테트청소년합창단 지휘자'))
  assert.ok(markup.includes('서울모테트음악재단 상임이사'))
  assert.ok(markup.includes('src="https://cdn.example.com/profile.jpg"'))
  assert.ok(markup.includes('alt="김형수 지휘자 공식 프로필"'))
  assert.ok(markup.includes('src="https://cdn.example.com/performance.jpg"'))
  assert.ok(markup.includes('alt="서울모테트청소년합창단 연주 사진"'))
})

test('현재 CMS 레거시 구조에서는 description을 약력으로, bio를 현직 목록으로 표시한다', () => {
  const markup = render({
    bio: [
      '현)서울모테트청소년합창단 지휘자',
      '(재)서울모테트음악재단 상임이사 겸',
      '서울모테트합창단 수석부지휘자',
    ].join('\n'),
    current_roles: null,
    description: `${exactParagraphOne}\n${exactParagraphTwo}`,
    name: '김형수',
    photo_url: null,
    profile_summary: '   ',
    role: '지휘자',
  })

  assert.ok(markup.includes(exactParagraphOne))
  assert.ok(markup.includes(exactParagraphTwo))
  assert.ok(markup.includes('서울모테트청소년합창단 지휘자'))
  assert.ok(
    markup.includes(
      '(재)서울모테트음악재단 상임이사 겸 서울모테트합창단 수석부지휘자',
    ),
  )
})

test('분리된 현직 표시는 경력 목록과 현재 역할을 구분하고 어느 쪽의 이력도 버리지 않는다', () => {
  for (const current_roles of ['주요 교육 경력\n강사 역임\n현)\n지휘자', '["주요 교육 경력","강사 역임","현)","지휘자"]']) {
    const markup = render({ current_roles })
    assert.match(markup, /<p>주요 교육 경력<\/p><ul><li>강사 역임<\/li><\/ul>/)
    assert.match(markup, /<ul aria-label="현재 주요 역할"><li>지휘자<\/li><\/ul>/)
    assert.doesNotMatch(markup, /<li>현\)<\/li>/)
  }
})

test('반응형 스타일은 동적 높이와 reduced-motion 안전장치를 유지한다', async () => {
  const css = await readFile(
    new URL('src/styles/conductor-profile.css', projectRoot),
    'utf8',
  )

  assert.match(css, /@media \(max-width: 1365px\)/)
  assert.match(css, /@media \(max-width: 620px\)/)
  assert.match(css, /prefers-reduced-motion: reduce/)
  assert.doesNotMatch(css, /\.conductor-profile__document\s*\{[^}]*height:\s*\d+px/s)
})
