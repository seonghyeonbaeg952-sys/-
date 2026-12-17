import { adminNavigationGroups } from '../../constants/navigation'
import { normalizePublicSearch } from '../../utils/publicSearch'

// Index only static menu labels and task vocabulary, never CMS records.
const terms: Record<string, string> = {
  '/admin': '대시보드 관리자홈 첫화면',
  '/admin/help': '도움말 사용법 가이드 매뉴얼 메뉴얼 설명서',
  '/admin/editor': '홈페이지수정 문구 글자 텍스트 디자인 배치 레이아웃 글꼴 폰트',
  '/admin/photos': '이미지 사진교체 배경 대표사진',
  '/admin/editor-english': '영문 번역 영어홈페이지 English',
  '/admin/contacts': '문의함 문의내역 연락 메시지 공연의뢰',
  '/admin/join-applications': '입단신청 입단원서 신청서 지원자 오디션 접수 인쇄 출력',
  '/admin/support-pledges': '후원신청 후원자 후원약정서 기부내역 접수 인쇄 출력',
  '/admin/hero-slides': '메인사진 첫화면 배너 슬라이더 히어로',
  '/admin/popups': '팝업사진 팝업이미지 팝업사진업로드 팝업이미지업로드 팝업창 팝업공지 공지팝업 팝업배너 팝업기간 팝업예약 popup',
  '/admin/about': '합창단소개 합창단정신 인사말',
  '/admin/conductor': '지휘 프로필 약력',
  '/admin/accompanist': '반주 피아니스트 프로필 약력',
  '/admin/members': '단원명단 이름 파트 단원소개',
  '/admin/history': '역사 활동기록',
  '/admin/concerts': '공연일정 연주회 음악회 공연장 공연등록 예매 티켓',
  '/admin/notices': '공지작성 공지사진 공지이미지 공지대표사진 공지대표이미지 사진업로드 본문사진 PDF첨부 게시물 게시판 공지글 블로그 새소식 소식 첨부파일',
  '/admin/gallery': '사진첩 갤러리사진 사진등록 사진업로드 공연사진 연습사진 앨범 포토',
  '/admin/videos': '동영상 유튜브 YouTube',
  '/admin/posters': '공연포스터 포스터아카이브',
  '/admin/settings': '연락처 전화 이메일 SNS 사이트설정 기본정보',
  '/admin/location': '지도 주소 위치 교통 주차 약도',
  '/admin/join': '단원모집 입단모집 모집기간 모집요강 입단절차 오디션안내 FAQ 자주묻는질문',
  '/admin/support': '후원계좌 후원금 기부안내 약정서원문',
  '/admin/sponsors': '협찬 후원기관 협력사 스폰서',
  '/admin/account': '비밀번호 암호 패스워드 로그인',
}

const index = adminNavigationGroups.flatMap(group => group.items.map(item => ({
  item: { label: item.label, href: item.href, group: group.label },
  name: normalizePublicSearch(item.label).replaceAll('·', ''),
  groupName: normalizePublicSearch(group.label).replaceAll('·', ''),
  aliases: (terms[item.href] ?? '').split(' ').map(normalizePublicSearch),
})))

export function searchAdminMenus(query: string) {
  const words = query.trim().split(/\s+/u).map(normalizePublicSearch)
  const phrase = words.join('').replaceAll('·', '')
  if (!phrase) return index.map(entry => entry.item)
  const action = /(?:추가|등록|작성|교체|변경|수정|편집|삭제|올리기|만들기|하기)$/u
  const task = phrase.replace(action, '') || phrase
  return index.flatMap(({ item, name, groupName, aliases }) => {
    const score = name === phrase ? 0
      : name.startsWith(phrase) ? 1
      : name.includes(phrase) ? 2
      : aliases.includes(phrase) ? 3
      : name.includes(task) ? 4
      : aliases.some(word => word.includes(task)) ? 5
      : groupName.includes(task) ? 6
      : words.every(word => [name, groupName, ...aliases].some(term => term.includes(word))) ? 7 : null
    return score === null ? [] : [{ item, score }]
  }).sort((a, b) => a.score - b.score).map(entry => entry.item)
}

export function adminHelpHref(query: string) {
  return query.trim() ? `/admin/help?${new URLSearchParams({ q: query.trim() })}` : '/admin/help'
}
