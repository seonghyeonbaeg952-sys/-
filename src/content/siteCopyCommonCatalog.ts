import { publicNavigation } from '../constants/navigation'
import type { SiteCopyDefinition } from '../types/siteEditor'

export function navigationCopyKey(href: string, suffix: 'label' | 'description' = 'label') {
  const route = href === '/' ? 'home' : href.replace(/[^a-z0-9]+/gi, '.').replace(/^\.|\.$/g, '')
  return `common.navigation.${route}.${suffix}`
}

// A destination is not a text identity: headings, short mobile labels and
// contextual links may intentionally use different words for the same URL.
export const navigationLabelVariants = [
  ['/concerts', '공연·소식', 'overview'], ['/join', '입단 안내', 'overview'],
  ['/about?section=conductor', '지휘자·반주자', 'combined'], ['/about?section=conductor', '지휘자', 'short'],
  ['/about?section=accompanist', '반주자', 'short'], ['/about?section=history', '연혁과 활동', 'activities'],
  ['/notices', '공연 소식', 'concertNews'], ['/join?section=faq', '자주 묻는 질문', 'full'],
  ['/contact?section=support', '후원·문의', 'combined'], ['/contact?section=location', '오시는 길', 'short'],
] as const

export function navigationLabelKey(href: string, originalLabel: string) {
  const variant = navigationLabelVariants.find(([route, label]) => route === href && label === originalLabel)
  return variant ? `${navigationCopyKey(href)}.${variant[2]}` : navigationCopyKey(href)
}

const megaGroupDefaults = {
  about: ['합창단 소개', '모테트 정신', '활동과 기록'], spirit: ['합창단 정신', '이어 온 정신', '함께하기'],
  concerts: ['공연 안내', '일정과 기록', '공지와 소식'], gallery: ['갤러리', '사진과 영상', '포스터 기록'],
  join: ['입단 안내', '지원 준비', '절차와 문의'], contact: ['후원·문의', '후원 안내', '문의와 위치'],
} as const
export function megaGroupCopyKey(href: string, code: string) { return `common.megaGroup.${href.replace(/^\//, '')}.${code}.title` }
const megaGroupDefinitions = Object.entries(megaGroupDefaults).flatMap(([route, titles]) => titles.map((defaultValue, index) => ({
  key: megaGroupCopyKey(`/${route}`, `0${index + 1}`), page: 'common' as const, section: '펼친 메뉴 제목', label: `${route} · ${defaultValue}`, defaultValue,
})))
const variantDefinitions = navigationLabelVariants.map(([href, defaultValue]) => ({
  key: navigationLabelKey(href, defaultValue), page: 'common' as const, section: '메뉴별 이름', label: `${defaultValue} (${href})`, defaultValue,
}))

const navigationDefinitions = publicNavigation.flatMap(item => [
  { href: item.href, label: item.label, description: item.description }, ...(item.children ?? []),
]).flatMap(item => (['label'] as const).flatMap(suffix => item[suffix] ? [{
  key: navigationCopyKey(item.href, suffix), page: 'common' as const, section: '메뉴',
  label: `${item.label} ${suffix === 'label' ? '메뉴 이름' : '설명'}`, defaultValue: item[suffix]!,
}] : []))

const workflowFields = [
  ['common.formLeave.title', '작성 중 이동', '확인 제목', '작성을 중단할까요?'],
  ['common.formLeave.message', '작성 중 이동', '확인 안내', '이 페이지를 나가면 아직 제출하지 않은 내용이 사라집니다.'],
  ['common.formLeave.stay', '작성 중 이동', '취소 버튼', '계속 작성하기'],
  ['common.formLeave.leave', '작성 중 이동', '나가기 버튼', '페이지 나가기'],
  ['common.quickCopy.link', '공유', '링크 복사', '링크 복사'],
  ['common.quickCopy.address', '공유', '주소 복사', '주소 복사'],
  ['common.quickCopy.copied', '공유', '복사 성공', '복사 완료'],
  ['common.quickCopy.help', '공유', '직접 복사 안내', '자동으로 복사할 수 없습니다. 아래 내용을 선택해 직접 복사해 주세요.'],
  ['common.quickCopy.close', '공유', '복사 창 닫기', '닫기'],
] as const

const fixed = [
  ['common.skip', '접근성', '본문 바로가기', '본문으로 바로가기'],
  ['common.header.apply', '메뉴', '입단신청 버튼', '입단신청'],
  ['common.header.open', '메뉴', '메뉴 열기', '메뉴 열기'],
  ['common.header.close', '메뉴', '메뉴 닫기', '메뉴 닫기'],
  ['common.footer.contact', '푸터', '연락처 표제', 'CONTACT'],
  ['common.footer.address', '푸터', '주소 라벨', '주소'],
  ['common.footer.phone', '푸터', '전화 라벨', '전화'],
  ['common.footer.email', '푸터', '이메일 라벨', '이메일'],
  ['common.footer.bugReportPrefix', '푸터', '버그 제보 문구 앞부분', '버그 제보는'],
  ['common.footer.bugReportSuffix', '푸터', '버그 제보 문구 뒷부분', '으로 해주세요.'],
  ['common.footer.explore', '푸터', '둘러보기 표제', 'EXPLORE'],
  ['common.footer.participate', '푸터', '참여 표제', 'TAKE PART'],
  ['common.footer.connect', '푸터', '채널 표제', 'CONNECT'],
  ['common.footer.empty', '푸터', '채널 빈 상태', '공식 채널 준비 중'],
  ['common.footer.admin', '푸터', '관리자 로그인', '관리자 로그인'],
  ['common.footer.top', '푸터', '맨 위 버튼', 'TOP'],
] as const

export const commonCopyDefinitions: SiteCopyDefinition[] = [
  { key: 'common.languageContentError', page: 'common', section: '영문 샘플 안내', label: '영문 자료 불러오기 실패 안내', defaultValue: 'Some English content could not be loaded. Available content is still shown.' },
  { key: 'common.languageContentRetry', page: 'common', section: '영문 샘플 안내', label: '영문 자료 재시도 버튼', defaultValue: 'Retry' },
  { key: 'common.languageContentRetrying', page: 'common', section: '영문 샘플 안내', label: '영문 자료 재시도 중', defaultValue: 'Retrying…' },
  ...new Map(navigationDefinitions.map(field => [field.key, field])).values(),
  ...[...fixed, ...workflowFields].map(([key, section, label, defaultValue]) => ({ key, page: 'common' as const, section, label, defaultValue })),
  ...variantDefinitions, ...megaGroupDefinitions,
]

const catalogueOnlyKeys = new Set([
  // Dialog prompts and clipboard notifications are plain strings, including their accessible labels.
  ...workflowFields.map(([key]) => key),
  'common.skip', 'common.header.open', 'common.header.close',
  // Sample feedback controls are editable ordinary copy, like native menu
  // labels; they are not character-formatting leaves on the original site.
  'common.languageContentError', 'common.languageContentRetry', 'common.languageContentRetrying',
  // Keep saved legacy copy compatible without promising character formatting
  // for labels that no longer render. Separate desktop profile labels use
  // their canonical keys; mobile labels retain their independent short keys.
  navigationCopyKey('/about?section=overview#spirit'),
  navigationLabelKey('/about?section=conductor', '지휘자·반주자'),
  navigationCopyKey('/about?section=history'),
])
export const commonRichCopyKeys: ReadonlySet<string> = new Set(commonCopyDefinitions
  .filter(field => !catalogueOnlyKeys.has(field.key))
  .map(field => field.key))
