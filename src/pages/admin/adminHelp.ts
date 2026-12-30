import { editorGuides } from './adminHelpEditor'
import { managementGuides } from './adminHelpManagement'
import { inboxGuides } from './adminHelpInbox'
import { adminNavigation } from '../../constants/navigation'
import { noticeAttachmentLimit, noticeAttachmentTypes } from '../../lib/noticeResources'
import { normalizePublicSearch } from '../../utils/publicSearch'

export const helpTopics = ['공지·팝업', '사진·영상', '공연', '합창단 관리', '홈페이지 편집', '접수·계정', '운영 설정', '검색·게시', '문제 해결'] as const
export type HelpTopic = (typeof helpTopics)[number]

export interface HelpGuide {
  example?: { src: string; caption: string }
  id: string
  topic: HelpTopic
  title: string
  description: string
  keywords: string
  steps: string[]
  paths: string[]
}

const guides: HelpGuide[] = [
  {
    example: { src: '/images/admin-help/gallery-upload.jpg', caption: '별도 업로드 버튼이 보이면 사진을 선택한 뒤 이 버튼부터 누르세요.' },
    id: 'upload', topic: '사진·영상',
    title: '사진은 언제 업로드되나요?',
    description: '사진을 선택한 뒤 별도 업로드 버튼이 있는지 확인하세요.',
    keywords: '이미지 업로드 파일 올리기 등록 용량 크기 순서 절차 형식 확장자',
    steps: [
      '공개해도 되는 JPG, PNG, WebP 사진을 한 장에 5MB 이하로 준비하세요. 단원 개인 사진이나 신청서 원본은 올리지 마세요.',
      '공지 본문·대표 이미지와 홈 팝업 사진은 선택한 뒤 미리보기를 확인하세요. 글이나 팝업을 저장할 때 함께 업로드됩니다.',
      '갤러리·공연·포스터·홈 슬라이드처럼 ‘선택한 이미지 업로드’가 보이는 화면에서는 먼저 그 버튼을 누르세요. 완료 메시지를 확인하고 항목을 저장하세요.',
      '홈페이지 사진 관리에서 고정 사진을 교체할 때는 업로드 후 ‘사진 초안 저장’과 ‘사진 게시’까지 진행하세요.',
    ],
    paths: ['/admin/photos', '/admin/gallery'],
  },
  {
    example: { src: '/images/admin-help/notice-compose.jpg', caption: '본문에서 글자를 선택하고 위쪽 도구로 크기, 색, 굵기를 바꾸세요.' },
    id: 'notice', topic: '공지·팝업',
    title: '문서처럼 공지사항 작성하기',
    description: '한글 문서를 쓰듯 본문에 바로 입력하고 필요한 부분만 꾸며 보세요.',
    keywords: '새 글 등록 글쓰기 작성 방법 에디터 서식 템플릿 블록 추가 수정 글자 굵게 형광펜 줄바꿈 블로그 한글 크기 밑줄 정렬 단축키 실행 취소',
    steps: [
      '공지사항 관리에서 ‘새 항목 추가’를 누르고 제목과 카테고리를 입력하세요. 검토 중이라면 ‘공개 여부’를 꺼 두세요.',
      '목록에서 먼저 보여 줄 한두 문장을 ‘요약’에 적으세요. 본문이 비어 있을 때는 공연 안내, 단원 모집, 연습 공지 양식으로 시작할 수 있습니다.',
      'Enter로 문단을 나누고 Shift+Enter로 줄만 바꿉니다. 글자를 선택한 뒤 굵게(Ctrl+B), 밑줄(Ctrl+U), 글자 크기나 색을 선택하세요. 작은 화면에서는 ‘더보기’를 누르면 나머지 도구가 보입니다.',
      '제목이나 목록은 ‘문단 모양’에서 고르세요. ‘문단 편집’으로 순서 변경, 복제, 삭제가 가능합니다. 실수했다면 실행 취소(Ctrl+Z), 다시 실행(Ctrl+Y)을 이용하세요.',
      '‘미리보기’에서 글의 순서와 사진 설명을 확인하세요. 수정할 때는 ‘편집으로’를 누르고, 마지막에 공개 여부를 확인해 저장하세요.',
    ],
    paths: ['/admin/notices'],
  },
  {
    example: { src: '/images/admin-help/notice-image.jpg', caption: '대체 텍스트에는 사진 속 장면을, 아래 설명에는 행사명이나 날짜를 적으세요.' },
    id: 'article-photo', topic: '공지·팝업',
    title: '공지 본문 사이에 사진 넣기',
    description: '사진마다 대체 텍스트를 적고 본문에서 위치를 확인합니다.',
    keywords: '공지사항 이미지 업로드 삽입 사진 올리기 본문 블록 사진 교체 캡션 alt 대체텍스트',
    steps: [
      '사진을 넣을 위치에 커서를 두고 ‘사진’을 누르세요. 복사한 사진 한 장을 본문에 바로 붙여넣어도 됩니다.',
      '‘사진 선택’에서 JPG, PNG, WebP 파일을 한 장씩 고르세요. 파일당 최대 5MB입니다.',
      '‘대체 텍스트’에 사진의 핵심 장면을 적으세요. 사진과 함께 화면에 보일 문구는 ‘사진 아래 설명’에 따로 입력하세요.',
      '‘삽입’을 누른 뒤 본문에서 사진을 다시 누르면 사진과 설명을 바꿀 수 있습니다. 위치를 바꾸려면 사진을 선택한 상태에서 ‘문단 편집’을 열어 보세요.',
      '‘미리보기’로 위치와 설명을 확인하고 공지를 저장하세요. 본문 사진도 그때 업로드됩니다.',
    ],
    paths: ['/admin/notices'],
  },
  {
    example: { src: '/images/admin-help/popup-upload.jpg', caption: '사진을 교체한 뒤 저장하기 전까지는 원래 사진으로 돌아갈 수 있습니다.' },
    id: 'cover', topic: '공지·팝업',
    title: '공지 대표 이미지와 홈 팝업 사진 교체하기',
    description: '올리기, 교체, 제거와 저장 전 원래 사진으로 되돌리는 방법입니다.',
    keywords: '팝업사진업로드 팝업사진올리기 대표 사진 썸네일 표지 커버 이미지 업로드 드래그 끌어놓기 제거 삭제 복구 복원 취소',
    steps: [
      '공지사항 관리의 ‘대표 이미지’ 또는 홈 팝업 관리의 ‘팝업 사진’에서 ‘사진 올리기’를 누르세요. 파일을 한 장 끌어 놓아도 됩니다.',
      'JPG, PNG, WebP 파일을 5MB 이하로 준비하세요. 이미 사진이 있다면 ‘사진 교체’를 누르고 새 미리보기를 확인하세요.',
      '사진을 빼려면 ‘사진 제거’를 누르세요. 저장 전에는 ‘원래 사진으로’ 또는 ‘선택 취소’로 되돌릴 수 있습니다.',
      '‘저장 전’ 표시가 있는 사진은 아직 업로드되지 않았습니다. 글이나 팝업을 저장하고 목록에서 대표 이미지를 확인하세요.',
    ],
    paths: ['/admin/notices', '/admin/popups'],
  },
  {
    example: { src: '/images/admin-help/notice-files.jpg', caption: '첨부한 파일의 이름과 개수를 확인하세요. 잘못 고른 파일은 ‘제거’를 누르세요.' },
    id: 'files', topic: '공지·팝업',
    title: '공지에 PDF·한글·오피스 파일 첨부하기',
    description: `파일마다 5MB 이하로, 기존 첨부를 포함해 최대 ${noticeAttachmentLimit}개까지 등록합니다.`,
    keywords: '공지사항 첨부파일 업로드 다운로드 문서 양식 신청서 한글 엑셀 워드 파워포인트 PPT HWP PDF 자료 올리기',
    steps: [
      '공지사항을 추가하거나 수정하고 아래쪽의 ‘첨부 파일’에서 파일을 고르세요. 여러 파일을 함께 선택할 수 있습니다.',
      `지원 형식은 ${noticeAttachmentTypes}입니다. 내용과 파일명에 개인정보나 내부 자료가 없는지 확인하세요.`,
      '파일 목록을 확인하세요. 잘못 선택했다면 해당 파일 옆의 ‘제거’를 누르고 다시 선택하세요.',
      '공지를 저장할 때 첨부 파일이 업로드됩니다. 공개 후 공지 상세 화면에서 다운로드해 문서가 열리는지 확인하세요.',
    ],
    paths: ['/admin/notices'],
  },
  {
    example: { src: '/images/admin-help/popup-picker.jpg', caption: '공개 공지를 선택하면 비어 있는 제목과 요약이 채워집니다.' },
    id: 'popup', topic: '공지·팝업',
    title: '홈 팝업에 공지 글 연결하기',
    description: '공지에서 제목과 요약을 가져오고 원문을 여는 버튼을 만듭니다.',
    keywords: '팝업창 공지사항 연결 만들기 등록 띄우기 생성 노출 기간 순서 바로가기 링크 배너 예약',
    steps: [
      '홈 팝업 관리에서 ‘새 항목 추가’를 누르세요. ‘공개 공지사항 연결’에서 글을 선택하면 링크와 비어 있는 제목·요약·버튼 문구가 채워집니다.',
      '직접 수정한 문구는 그대로 유지됩니다. 공지 원문을 나중에 수정했다면 팝업 요약도 확인하세요. 버튼이 필요 없으면 문구와 링크를 모두 비우세요.',
      '사진을 추가했다면 이미지 대체 텍스트를 적으세요. ‘미리보기로 이동’을 눌러 사진과 글을 확인하세요.',
      '한국 시간 기준 노출 시작일과 종료일을 정하세요. 두 날짜를 모두 포함하며, 비운 날짜에는 제한이 없습니다.',
      '공개 여부와 표시 순서를 확인해 저장하세요. 노출 대상 중 숫자가 작은 순서대로 최대 3개가 표시됩니다.',
    ],
    paths: ['/admin/popups', '/admin/notices'],
  },
  {
    example: { src: '/images/admin-help/notice-pin.jpg', caption: '상단 고정과 공개 여부는 별개입니다. 공개 여부도 확인하세요.' },
    id: 'pin', topic: '공지·팝업',
    title: '중요 공지를 상단에 고정하고 종료일 정하기',
    description: '고정이 끝난 글은 공개 상태를 유지한 채 일반 공지로 남습니다.',
    keywords: '중요공지 상단고정 핀 기간 만료 순서 예약 해제 숨김',
    steps: [
      '공지사항 관리에서 해당 글을 열고 ‘중요 공지’를 켜세요.',
      '‘중요 표시 종료일’에 마지막 고정 날짜를 입력하세요. 한국 시간으로 해당 날짜까지 유지됩니다. 비우면 자동으로 끝나지 않습니다.',
      '‘공개 여부’를 켜고 저장하세요. 고정만 해제할 때는 ‘중요 공지’를 끄고 저장하세요.',
    ],
    paths: ['/admin/notices'],
  },
  {
    example: { src: '/images/admin-help/notice-preview.jpg', caption: '‘편집으로’를 누르면 미리보기에서 작성 중인 글로 돌아갑니다.' },
    id: 'article-publish', topic: '공지·팝업',
    title: '미리보기로 공지 확인하고 공개하기',
    description: '원고를 먼저 저장해 두고 준비가 끝났을 때 공개할 수 있습니다.',
    keywords: '비공개 초안 임시저장 발행 수정 검토 공개 취소 원고',
    steps: [
      '검토할 때는 상단의 ‘공개 여부’를 끄고 작성하세요. 본문은 자동으로 저장되지 않으니 창을 닫기 전에 저장하세요.',
      '‘미리보기’에서 제목, 요약, 사진 순서와 강조한 글자를 확인하세요. ‘편집으로’를 누르면 이어서 수정할 수 있습니다.',
      '외부 링크와 첨부 파일은 편집기 아래에서 따로 확인하세요. 사진 속 얼굴과 문서에 공개하면 안 되는 정보가 없는지 살피세요.',
      '공개할 때는 글을 다시 열고 ‘공개 여부’를 켠 뒤 저장하세요. 공지사항에서 제목을 검색해 결과를 확인하세요.',
    ],
    paths: ['/admin/notices'],
  },
  {
    example: { src: '/images/admin-help/notice-link.jpg', caption: '버튼 이름과 이동할 웹 주소를 따로 적으세요.' },
    id: 'notice-link', topic: '공지·팝업',
    title: '글 안에 예매처나 신청 링크 넣기',
    description: '본문 여러 곳에 목적이 다른 링크를 각각 넣을 수 있습니다.',
    keywords: '외부 주소 url 하이퍼링크 연결 버튼 사이트',
    steps: [
      '본문에서 링크를 넣을 위치에 커서를 두고 ‘링크’를 누르세요. Ctrl+K로도 열 수 있습니다.',
      '‘공연 예매하기’처럼 이동할 곳이 분명한 문구를 적으세요. 주소는 https://부터 끝까지 붙여 넣으세요.',
      '미리보기에서 링크를 눌러 목적지가 맞는지 확인하세요. 글 아래에 한 번만 표시할 링크라면 ‘외부 링크’ 칸에 넣어도 됩니다.',
    ],
    paths: ['/admin/notices'],
  },
  {
    example: { src: '/images/admin-help/popup-preview.jpg', caption: '노출 상태와 방문자에게 보일 팝업을 한 자리에서 확인하세요.' },
    id: 'popup-dates', topic: '공지·팝업',
    title: '팝업 노출 기간과 순서 정하기',
    description: '미리보기와 노출 상태를 확인한 다음 저장하세요.',
    keywords: '팝업 예약 시간 정렬 우선순위 종료 오늘 하루 보지 않기 오늘은 보지 않기 포스터 휴대폰 드래그 위치 이동',
    steps: [
      '‘노출 기간’에서 시작일과 종료일을 고르세요. 하루만 띄우려면 같은 날짜를 양쪽에 넣으세요.',
      '‘표시 순서’ 숫자가 작을수록 먼저 뜹니다. 같은 날 공개하는 팝업은 최대 3개까지 보여 줍니다.',
      '사진과 버튼을 넣고 ‘팝업 내용’을 비우면 휴대폰과 PC에서 작은 포스터가 바로 보입니다. 포스터나 하단 버튼을 누르면 설정한 주소로 이동합니다.',
      'PC에서는 팝업 위쪽 테두리나 포스터를 마우스로 끌어 옮길 수 있습니다. 키보드로는 Tab 키로 ‘팝업 위치 이동’ 버튼을 선택한 뒤 방향키를 누르세요. 휴대폰에서는 위치가 고정됩니다.',
      '오른쪽 위 ×를 누르면 팝업이 닫힙니다. ‘오늘 하루 보지 않기’(휴대폰에서는 ‘오늘은 보지 않기’)를 누르면 그날은 다시 뜨지 않습니다.',
      '‘공개 여부’를 켜고 미리보기 옆 상태를 확인하세요. ‘공개 예정’이면 한국 시간 기준 시작일에 나타납니다.',
      '저장 후 홈을 새로고침하세요. 그날 이미 ‘오늘 하루 보지 않기’를 눌렀다면 다른 브라우저에서 확인하세요.',
    ],
    paths: ['/admin/popups'],
  },
  {
    example: { src: '/images/admin-help/concert-form.jpg', caption: '공연 날짜와 시간, 장소를 구분해 입력하세요.' },
    id: 'concert', topic: '공연',
    title: '공연 일정과 장소 등록하기',
    description: '공연 안내에 올라갈 날짜, 시간과 포스터를 정합니다.',
    keywords: '정기연주회 공연 관리 일정 달력 공연장 등록 카테고리',
    steps: [
      '공연 관리에서 ‘새 항목 추가’를 누르고 공연명을 입력하세요. 정기연주회, 초청연주 등 맞는 카테고리를 고르세요.',
      '달력에서 실제 공연 날짜를 고르세요. 공연 시간은 19:30처럼 적고 장소는 공연장과 홀 이름까지 적으세요.',
      '공연 포스터 파일을 고르고 ‘선택한 이미지 업로드’를 누르세요. 포스터 제목과 날짜가 맞는지 확인하세요.',
      '상태와 공개 여부를 정하고 저장하세요. 공연 일정에서 날짜를 찾아 상세 화면까지 확인하세요.',
    ],
    paths: ['/admin/concerts'],
  },
  {
    example: { src: '/images/admin-help/concert-program.jpg', caption: '공연 설명과 곡목, 출연 정보를 나눠 적으세요.' },
    id: 'program', topic: '공연',
    title: '공연 설명, 프로그램과 출연진 작성하기',
    description: '소개 글과 곡목, 출연자 명단을 따로 정리합니다.',
    keywords: '곡명 레퍼토리 음악회 연주자 출연 프로그램 노트 줄바꿈',
    steps: [
      '공연 관리에서 수정할 공연을 열고 ‘공연 설명’에 공연의 주제와 관람 안내를 적으세요.',
      '‘프로그램’에는 한 줄에 한 곡씩, ‘출연’에는 한 줄에 한 사람 또는 한 단체씩 입력하세요.',
      '저장한 뒤 공연 상세에서 순서를 확인하세요. 별도 안내문이나 자료를 배포할 때는 공지사항에 글과 첨부 파일을 올리세요.',
    ],
    paths: ['/admin/concerts'],
  },
  {
    example: { src: '/images/admin-help/concert-tickets.jpg', caption: '공연 날짜와 예매 시작일을 혼동하지 않도록 확인하세요.' },
    id: 'tickets', topic: '공연',
    title: '예매 링크와 예매 시작 시각 설정하기',
    description: '예매처를 연결하고 입장권 판매를 시작하는 시각을 정합니다.',
    keywords: '티켓 링크 예약 신청 예매 오픈 일정 한국 시간',
    steps: [
      '예매처에서 해당 공연의 상세 페이지를 열고 전체 주소를 복사해 ‘예매 링크’에 붙여 넣으세요.',
      '‘예매 시작 (한국 시간)’에서 예매를 시작할 날짜와 시간을 고르세요. 비우면 공연 공개와 함께 링크가 표시됩니다.',
      '별도 신청서를 받는 공연은 ‘신청 URL’을 확인하세요. 예매 종료나 취소 시에는 상태와 연결 주소를 함께 점검하세요.',
      '저장하고 공개 공연의 상세 화면을 확인하세요. 예매가 열리면 버튼을 눌러 해당 공연으로 연결되는지 확인하세요.',
    ],
    paths: ['/admin/concerts'],
  },
  {
    example: { src: '/images/admin-help/posters.jpg', caption: '갤러리에 올릴 포스터는 포스터 관리에서 선택하세요.' },
    id: 'poster', topic: '공연',
    title: '갤러리 포스터와 공연 연결하기',
    description: '공연 상세의 포스터와 갤러리 포스터는 각각 관리합니다.',
    keywords: '포스터 기록 아카이브 이미지 전단 행사 연결',
    steps: [
      '포스터 관리에서 새 항목을 추가하세요. 제목을 적고 포스터 파일을 선택한 뒤 ‘선택한 이미지 업로드’를 누르세요.',
      '‘공연 날짜’에 공연일을 넣고 ‘관련 공연’에서 미리 등록한 공연을 선택하세요.',
      '표시 순서와 공개 여부를 확인한 뒤 저장하세요. 갤러리에서 포스터를 크게 열고 연결한 공연이 맞는지 확인하세요.',
    ],
    paths: ['/admin/posters', '/admin/concerts'],
  },
  {
    example: { src: '/images/admin-help/find.jpg', caption: '예를 들어 ‘팝업 사진’을 입력하면 홈 팝업 관리와 관련 도움말로 연결됩니다.' },
    id: 'guide', topic: '검색·게시',
    title: '도움말에서 필요한 화면 찾기',
    description: '메뉴나 검색어로 사용법을 찾고 예시 화면을 크게 볼 수 있습니다.',
    keywords: '도움말 사용법 화면 확대 가이드',
    steps: [
      '관리자 상단의 ‘메뉴 검색’에서 원하는 작업을 입력하세요. 단축키는 Ctrl+K 또는 Mac의 ⌘+K입니다.',
      '찾는 기능이 바로 보이지 않으면 ‘도움말에서 찾기’를 누르세요. ‘모든 관리 메뉴’에서 화면을 고르면 그 화면의 설명만 모아 볼 수 있습니다.',
      '제목을 눌러 설명을 펼치세요. 예시 이미지를 누르면 커지고 ‘확대’를 누르면 세부 내용을 스크롤해 볼 수 있습니다.',
      '설명 아래의 관리 메뉴를 눌러 작업을 시작하세요. 다른 기능을 찾으려면 메뉴를 ‘모든 관리 메뉴’로 돌려놓으세요.',
    ],
    paths: ['/admin/help'],
  },
  {
    example: { src: '/images/admin-help/gallery.jpg', caption: '갤러리 제목과 카테고리를 적고 사진을 선택한 모습입니다.' },
    id: 'gallery', topic: '사진·영상',
    title: '갤러리 사진과 공연 포스터 등록하기',
    description: '여러 장을 한 번에 등록하거나 기존 사진을 선택해 다른 앨범으로 옮길 수 있습니다.',
    keywords: '갤러리 이미지 올리기 포스터 업로드 공연 사진 연혁 관련공연 촬영일 앨범 여러 장 일괄 대분류 재시도 기존 사진 선택 분류 변경 이동',
    steps: [
      '여러 장을 올리려면 갤러리 관리에서 ‘사진 여러 장 등록’을 누르세요. 대분류와 앨범 이름을 한 번 입력하거나 기존 앨범을 선택하세요.',
      '사진을 한꺼번에 선택하거나 끌어 놓으세요. 순서와 공개 여부를 확인한 뒤 등록하면 사진마다 항목이 만들어집니다. 실패한 사진만 다시 시도할 수 있습니다.',
      '이미 올린 사진은 목록에서 사진을 눌러 선택하세요. ‘이 페이지 전체 선택’은 현재 보이는 사진에만 적용됩니다. 다른 페이지에서 선택한 사진도 선택 수에 포함됩니다.',
      '대분류를 고르면 그 안의 앨범만 표시됩니다. 앨범과 제목으로 범위를 좁히고 ‘사진 보기’를 누르면 큰 사진을 한눈에 볼 수 있습니다. ‘필터 초기화’를 눌러도 선택한 사진은 유지됩니다.',
      '‘대분류·앨범 변경’을 누르고 기존 앨범을 고르거나 새 대분류와 앨범 이름을 입력하세요. 옮길 사진을 확인한 뒤 ‘변경하기’를 누르세요. 사진 제목과 공개 여부는 유지됩니다.',
      '한 장씩 올릴 때는 갤러리 관리에서 ‘새 항목 추가’를 누르세요. 포스터 모음은 ‘포스터 관리’, 공연 상세에 보일 포스터는 ‘공연 관리’에서 해당 항목을 여세요.',
      'JPG, PNG, WebP 사진을 5MB 이하로 준비하고 선택하거나 끌어 놓으세요. 잘못 선택했다면 ‘선택 취소’를 누르세요.',
      '미리보기를 확인하고 ‘선택한 이미지 업로드’를 누르세요. 업로드가 끝날 때까지 편집창을 유지하세요.',
      '제목과 공개 여부를 확인하세요. 갤러리에서는 촬영일을 입력하고, 관련 공연이 있으면 선택하세요.',
      '‘저장’을 누르고 공개 화면을 확인하세요. 연혁 이미지도 같은 순서로 올립니다.',
    ],
    paths: ['/admin/gallery', '/admin/posters', '/admin/concerts', '/admin/history'],
  },
  {
    example: { src: '/images/admin-help/editor-photo-replace.jpg', caption: '교체 미리보기에서 현재 사진과 새 사진을 비교한 뒤 초안을 저장하세요.' },
    id: 'photos', topic: '사진·영상',
    title: '홈페이지 사진을 교체하고 원본 복원하기',
    description: '페이지에 고정된 사진과 콘텐츠에 연결된 사진의 반영 방법이 다릅니다.',
    keywords: '홈페이지 사진 관리 이미지 업로드 바꾸기 교체 복원 복구 배경 히어로 로고 위치',
    steps: [
      '홈페이지 사진 관리에서 사용 위치를 검색하세요. ‘사진 교체’는 페이지 고정 사진, ‘원본 사진 교체’는 콘텐츠 관리의 사진입니다.',
      '새 파일을 선택하고 ‘선택한 이미지 업로드’를 누르세요. 교체 미리보기와 대체 설명을 확인하세요.',
      '고정 사진은 ‘사진 초안 저장’ 후 ‘사진 게시’를 누르세요. 처음 사진으로 되돌리려면 ‘기본 사진으로 복원’을 선택하고 다시 초안 저장과 게시를 진행하세요.',
      '콘텐츠 사진은 ‘사진 저장·적용’을 누르면 같은 원본을 쓰는 화면에 함께 반영됩니다. 비공개 콘텐츠는 비공개로 유지됩니다.',
    ],
    paths: ['/admin/photos'],
  },
  {
    example: { src: '/images/admin-help/heroslides.jpg', caption: '슬라이드 사진을 업로드하고 이미지 대체 텍스트를 적으세요.' },
    id: 'slide', topic: '사진·영상',
    title: '첫 화면 슬라이드 사진 바꾸기',
    description: '홈 첫 화면의 사진과 제목, 노출 순서를 함께 관리합니다.',
    keywords: '메인 대표 배너 히어로 hero 홈 슬라이드 이미지 업로드 변경',
    steps: [
      '홈 슬라이드 관리에서 기존 슬라이드를 수정하거나 ‘새 항목 추가’를 누르세요.',
      '‘슬라이드 이미지’에서 파일을 고르고 ‘선택한 이미지 업로드’를 누르세요. 관리용 제목과 이미지 대체 텍스트를 입력하세요.',
      '공개 여부와 표시 순서를 정해 저장하세요. 사진 위의 공통 소개 문구는 ‘홈페이지 편집 · 미리보기’에서 변경하세요.',
    ],
    paths: ['/admin/hero-slides'],
  },
  {
    example: { src: '/images/admin-help/videos.jpg', caption: 'YouTube 주소와 제목을 먼저 적고 필요할 때만 썸네일을 지정하세요.' },
    id: 'video', topic: '사진·영상',
    title: '갤러리에 유튜브 영상 올리기',
    description: 'YouTube 주소를 연결하고 필요한 경우 썸네일을 따로 올립니다.',
    keywords: '유튜브 youtube 동영상 비디오 영상 업로드 링크 썸네일 대표 사진',
    steps: [
      '영상 관리에서 ‘새 항목 추가’를 누르고 제목과 ‘YouTube URL’을 입력하세요. 저장할 때 영상 ID를 추출합니다.',
      '기본 썸네일을 쓰려면 사진을 비워 두세요. 따로 지정하려면 ‘영상 썸네일 사진’에서 파일을 고르고 ‘선택한 이미지 업로드’를 누르세요.',
      '표시 순서와 공개 여부를 확인해 저장한 뒤 갤러리의 영상 탭에서 재생해 보세요.',
    ],
    paths: ['/admin/videos'],
  },
  {
    example: { src: '/images/admin-help/find.jpg', caption: '검색한 메뉴로 바로 가거나 같은 단어로 도움말을 찾을 수 있습니다.' },
    id: 'find', topic: '검색·게시',
    title: '관리 메뉴와 작성한 글 검색하기',
    description: '메뉴 검색, 목록 검색, 홈페이지 문구 검색을 목적에 맞게 사용하세요.',
    keywords: '검색 찾기 어디 위치 메뉴 관리 화면 검색어 공지 제목 필터',
    steps: [
      '상단 ‘메뉴 검색’에 업무나 메뉴 이름을 입력하세요. 관리 화면으로 이동하거나 같은 검색어로 도움말을 열 수 있습니다.',
      '공지나 공연은 해당 관리 화면의 목록에서 제목을 검색하세요. 찾는 항목이 없으면 적용된 카테고리와 공개 상태 등 필터를 확인하세요.',
      '페이지에 적힌 문구를 바꾸려면 ‘홈페이지 편집 · 미리보기’에서 전체 문구를 검색하세요. 공지 제목과 공연명은 각각의 관리 화면에서 수정하세요.',
      '도움말에서는 제목과 설명, 단계별 안내를 검색합니다. 검색어를 지우거나 ‘전체’를 눌러 범위를 넓혀 보세요.',
    ],
    paths: ['/admin/editor', '/admin/notices'],
  },
  {
    example: { src: '/images/admin-help/editor-publish.jpg', caption: '게시 전 확인창에서 바뀔 항목과 적용 기기를 확인하세요.' },
    id: 'publish', topic: '검색·게시',
    title: '임시저장한 홈페이지 문구 게시하기',
    description: '페이지별 초안을 확인하고 공개한 뒤 이전 버전도 다시 불러올 수 있습니다.',
    keywords: '편집 미리보기 저장 게시 공개 배포 적용 과거 이력 복원 롤백 초안',
    steps: [
      '홈페이지 편집 · 미리보기에서 페이지와 기기 범위를 고르고 문구를 수정하세요.',
      '미리보기로 화면을 살피고 ‘임시저장’을 누르세요. 임시저장한 초안은 방문자 화면에 보이지 않습니다.',
      '게시할 페이지와 변경 내용을 확인하고 게시하세요. ‘공개 화면 보기’에서 결과를 확인하세요.',
      '이전 상태로 돌아가려면 게시 이력에서 ‘초안으로 불러오기’를 선택하세요. 복원된 내용을 확인하고 다시 게시하세요.',
    ],
    paths: ['/admin/editor'],
  },
  {
    example: { src: '/images/admin-help/editor-english.jpg', caption: '영어 버전에서 편집할 화면과 기기 범위를 먼저 정하세요.' },
    id: 'english', topic: '검색·게시',
    title: '영문 문구와 사진 별도 게시하기',
    description: '공통 항목은 한국어에서 관리하고 영어 번역과 사진은 따로 게시합니다.',
    keywords: '영문 영어 영어버전 English 번역 영문이미지 업로드 게시',
    steps: [
      '공지·공연은 한국어 항목을 먼저 저장한 뒤 목록에서 ‘English 작성·수정’을 여세요. 날짜, 분류와 공개 여부는 한국어 항목에서 확인하세요.',
      '영문 문구와 지원하는 사진을 준비하세요. ‘선택한 이미지 업로드’ 버튼이 보이면 업로드를 마치고 영문 초안을 임시저장하세요.',
      '변경 내용을 확인하고 영어 버전을 게시하세요. 고정된 페이지 문구는 ‘영어 버전 변경’에서 편집합니다.',
      '홈페이지 사진 관리에서 영문 사진만 바꾸는 경우 ‘사진 초안 저장’ 후 ‘영어 사진 게시’를 누르세요.',
    ],
    paths: ['/admin/editor-english', '/admin/photos'],
  },
  {
    example: { src: '/images/admin-help/upload-error.jpg', caption: '지원하지 않는 사진을 선택하면 해당 칸에 오류가 표시됩니다.' },
    id: 'file-errors', topic: '문제 해결',
    title: '업로드가 실패하거나 저장할 수 없을 때',
    description: '파일 형식과 용량, 필수 항목, 연결 상태 순서로 점검하세요.',
    keywords: '오류 에러 실패 안됨 안돼 안돼요 안되요 안된다 저장 버튼 비활성화 용량 너무 큼 파일 형식 확장자 HEIC 권한',
    steps: [
      '화면에 표시된 지원 형식과 용량을 확인하세요. HEIC 사진은 JPG로 내보내세요. 확장자만 바꾸지 마세요.',
      '빈 파일이나 열리지 않는 파일은 원본에서 다시 저장하세요. 큰 사진은 크기를 줄이거나 압축한 뒤 다시 선택하세요.',
      '‘선택한 이미지 업로드’ 버튼이 있으면 업로드를 마치거나 선택을 취소하세요. 공지 본문 사진은 대체 텍스트도 입력해야 합니다.',
      '편집창을 유지하고 인터넷 연결과 필드 아래 오류를 확인한 뒤 다시 시도하세요. 권한 오류가 반복되면 관리자에게 해당 메뉴와 오류 문구를 알려 주세요.',
    ],
    paths: [],
  },
  {
    example: { src: '/images/admin-help/popup-example.jpg', caption: '‘오늘 하루 보지 않기’를 누른 브라우저에서는 당일 같은 팝업이 다시 뜨지 않습니다.' },
    id: 'visibility', topic: '문제 해결',
    title: '저장했는데 사진이나 팝업이 보이지 않을 때',
    description: '공개 여부, 게시 상태, 한국 시간 기준 노출 기간을 확인하세요.',
    keywords: '사진 안보여요 안보임 안뜸 팝업 안떠요 안나와요 미반영 숨김 비공개 오늘하루보지않기',
    steps: [
      '관리 목록에서 항목을 다시 열고 ‘공개 여부’와 저장된 내용을 확인하세요. 사진 업로드만 하고 항목 저장을 빠뜨리지 않았는지 살피세요.',
      '페이지 문구나 고정 사진이 초안 상태라면 공개할 버전을 미리 확인한 다음 게시하세요.',
      '홈 팝업에서 한국 시간 기준 노출 기간과 표시 순서를 확인하세요. 공개 기간에 해당하는 팝업 중 앞의 3개만 표시됩니다.',
      '‘오늘 하루 보지 않기’를 눌렀다면 같은 브라우저에서는 그날 다시 뜨지 않습니다. 관리자 미리보기나 새 비공개 창에서 확인하세요.',
    ],
    paths: ['/admin/popups', '/admin/photos'],
  },
]

export const helpGuides = [...guides, ...managementGuides, ...editorGuides, ...inboxGuides].map(({ paths, ...guide }) => ({
  ...guide,
  links: adminNavigation.filter(item => paths.includes(item.href)),
}))

function normalize(text: string) {
  return normalizePublicSearch(text)
    .replace(/이미지|그림/g, '사진')
    .replace(/공지사항|공지글/g, '공지')
    .replace(/유튜브|youtube|동영상/g, '영상')
    .replace(/올리기|올리는법|올리는방법/g, '업로드')
}

const index = helpGuides.map(guide => ({
  guide,
  title: normalize(guide.title),
  keywords: normalize(guide.keywords),
  body: normalize([guide.description, ...guide.steps, ...guide.links.map(link => link.label)].join(' ')),
}))

export function searchHelp(query: string, topic?: HelpTopic) {
  const parts = query.trim().split(/\s+/u).map(normalize).filter(Boolean)
  const phrase = normalize(query)
  return index
    .filter(({ guide }) => !topic || topic === guide.topic)
    .map(({ guide, title, keywords, body }) => {
      const match = (term: string): number => title.includes(term) ? 5 : keywords.includes(term) ? 3 : body.includes(term) ? 1 : 0
      const exact = phrase ? match(phrase) : 0
      const scores = parts.map(match)
      return { guide, score: exact * 10 + (scores.every(Boolean) ? scores.reduce((sum, n) => sum + n, 0) : 0) }
    })
    .filter(({ score }) => !phrase || score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ guide }) => guide)
}
