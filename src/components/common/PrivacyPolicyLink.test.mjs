import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

const vite = await createServer({
  configFile: false, envDir: false, appType: 'custom', logLevel: 'silent',
  server: { middlewareMode: true }, cacheDir: 'node_modules/.vite-privacy-policy-link-test',
})
after(() => vite.close())
const { SampleLanguageContext } = await vite.ssrLoadModule('/src/features/sample-language/useSampleLanguage.ts')
const { publicLanguageHref } = await vite.ssrLoadModule('/src/features/sample-language/sampleLanguageModel.ts')
const { Footer } = await vite.ssrLoadModule('/src/components/layout/Footer.tsx')
const { default: PrivacyPage } = await vite.ssrLoadModule('/src/pages/public/PrivacyPage.tsx')
const { ContactInquiryForm } = await vite.ssrLoadModule('/src/components/contact/ContactInquiryForm.tsx')
const { SupportPledgeForm } = await vite.ssrLoadModule('/src/components/contact/SupportPledgeForm.tsx')
const { mockSiteSettings, mockSupportSettings } = await vite.ssrLoadModule('/src/constants/mockData.ts')

// No effects, network, or form handlers run during static rendering.
function render(element, language, isSample = false) {
  const value = {
    enabled: true, isSample, language, setLanguage() {},
    translate: text => text, translateData: data => data, translateHome: data => data,
    href: path => publicLanguageHref(path, language, isSample),
  }
  return renderToStaticMarkup(h(MemoryRouter, null, h(SampleLanguageContext, { value }, element)))
}

const surfaces = [
  h(Footer),
  h(ContactInquiryForm, { initialType: 'general' }),
  h(SupportPledgeForm, { settings: mockSupportSettings, siteSettings: mockSiteSettings }),
]

test('the policy distinguishes paper originals from online records in both languages', () => {
  const ko = render(h(PrivacyPage), 'ko')
  assert.match(ko, /추천서 관련 정보.*추천서 PDF는 선택 사항입니다/)
  assert.match(ko, /온라인 지원서와 첨부파일은 접수 후 1년/)
  assert.match(ko, /불합격자의 종이 원서와 실물 첨부자료\(사진·추천서\)는 접수일부터 1년이 지나면 파기/)
  assert.match(ko, /실제로 입단한 단원의 종이 원서와 실물 첨부자료만 평생 보관/)
  assert.doesNotMatch(ko, /입단 결과와 관계없이|지원자의 평생/)
  assert.match(ko, /온라인 종교 정보는 접수 후 90일/)
  assert.match(ko, /후원 약정 관리가 끝날 때까지/)
  assert.match(ko, /서울모테트청소년합창단 사무국/)
  const en = render(h(PrivacyPage), 'en')
  assert.match(en, /recommendation details .*a PDF recommendation letter are optional/)
  assert.match(en, /online applications and attachments for one year/)
  assert.match(en, /unsuccessful, we destroy your paper application, photograph and recommendation letter one year after receipt/)
  assert.match(en, /these paper records for your lifetime only if you join the choir/)
  assert.doesNotMatch(en, /regardless of the admission decision/)
  assert.match(en, /online answer for 90 days/)
  assert.match(en, /href="\/contact\?section=inquiry&amp;lang=en#form"/)
})

test('footer and both forms open the matching policy in a separate tab without leaking draft data', () => {
  for (const [language, sample, expected] of [
    ['ko', false, '/privacy'], ['en', false, '/privacy?lang=en'],
    ['ko', true, '/sample/privacy?lang=ko'], ['en', true, '/sample/privacy?lang=en'],
  ]) {
    for (const element of surfaces) {
      const html = render(element, language, sample)
      const links = html.match(/<a [^>]*class="privacy-policy-link[^"]*"[^>]*>/g) ?? []
      assert.equal(links.length, 1)
      assert.ok(links[0].includes(`href="${expected}"`))
      assert.match(links[0], /target="_blank"/)
      assert.match(links[0], /rel="noopener noreferrer"/)
      assert.match(links[0], language === 'ko' ? /개인정보 처리방침 \(새 탭에서 열기\)/ : /Privacy Policy \(opens in a new tab\)/)
      for (const label of html.match(/<label\b[^>]*>[\s\S]*?<\/label>/g) ?? []) assert.doesNotMatch(label, /privacy-policy-link/)
    }
  }
})

test('consent checkboxes describe the purpose, fields, refusal and distinct retention period before consent', () => {
  for (const [element, id, ko, en] of [
    [surfaces[1], 'contact-privacy_agreed', ['문의 접수 및 답변', '문의 접수 후 1년', '전화번호, 제목'], ['answering your enquiry', 'One year', 'Phone number and subject']],
    [surfaces[2], 'support-privacy', ['후원 안내 및 약정 관리', '후원 약정 관리 종료까지', '서명 이미지'], ['managing your pledge', 'Until we finish administering your pledge', 'signature image']],
  ]) {
    for (const language of ['ko', 'en']) {
      const html = render(element, language)
      const input = html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`))?.[0]
      assert.ok(input)
      assert.match(input, /required=""/)
      assert.doesNotMatch(input, /checked=""/)
      const descriptions = input.match(/aria-describedby="([^"]+)"/)?.[1].split(' ') ?? []
      assert.ok(descriptions.length)
      for (const name of descriptions) {
        assert.ok(html.includes(`id="${name}"`))
        assert.ok(html.indexOf(`id="${name}"`) < html.indexOf(input))
      }
      const expected = language === 'ko'
        ? [...ko, '필수 항목', '선택 항목', '동의를 거부할 수 있습니다', '사무국 대표 연락처']
        : [...en, 'Required', 'Optional', 'You may decline consent', 'choir office']
      for (const phrase of expected) assert.ok(html.includes(phrase), phrase)
    }
  }
})
