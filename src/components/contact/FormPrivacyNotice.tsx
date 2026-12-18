import type { ReactNode } from 'react'
import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import { PrivacyPolicyLink } from '../common/PrivacyPolicyLink'
import './FormPrivacyNotice.css'

const copy = {
  ko: {
    required: '필수 항목', optional: '선택 항목', period: '보유기간',
    office: '개인정보 관련 문의는 홈페이지 하단의 사무국 대표 연락처를 이용해 주세요.',
    inquiry: {
      title: '문의 접수 및 답변',
      required: '이름, 이메일, 문의 유형, 문의 내용',
      optional: '전화번호, 제목',
      period: '문의 접수 후 1년',
      refusal: '동의를 거부할 수 있습니다. 필수 항목에 동의하지 않으면 온라인 문의를 접수할 수 없습니다.',
    },
    pledge: {
      title: '후원 안내 및 약정 관리',
      required: '이름, 휴대전화, 이메일, 후원 구분, 후원 금액, 서명자명(기본값은 이름)',
      optional: '주소, 생년월일, 성별, 입금자명, 약정 날짜, 서명 이미지',
      period: '후원 약정 관리 종료까지',
      refusal: '동의를 거부할 수 있습니다. 필수 항목에 동의하지 않으면 온라인 후원 약정을 접수할 수 없습니다.',
    },
  },
  en: {
    required: 'Required', optional: 'Optional', period: 'Retention',
    office: 'For privacy questions, contact the choir office using the details at the bottom of this page.',
    inquiry: {
      title: 'Receiving and answering your enquiry',
      required: 'Name, email, enquiry type and message',
      optional: 'Phone number and subject',
      period: 'One year from receipt of your enquiry',
      refusal: 'You may decline consent. Without consent to the required items, you cannot submit an enquiry online.',
    },
    pledge: {
      title: 'Providing support information and managing your pledge',
      required: 'Name, mobile number, email, donor type, amount and signer’s name (your name by default)',
      optional: 'Address, date of birth, gender, depositor’s name, pledge date and signature image',
      period: 'Until we finish administering your pledge',
      refusal: 'You may decline consent. Without consent to the required items, you cannot submit a pledge online.',
    },
  },
}

export function FormPrivacyNotice({ form, id, children }: {
  form: 'inquiry' | 'pledge'
  id: string
  children: ReactNode
}) {
  const { language } = useSampleLanguage()
  const labels = copy[language]
  const notice = labels[form]
  return (
    <div className="form-privacy">
      <div className="form-privacy__heading">
        <strong id={`${id}-purpose`}>{notice.title}</strong>
        <PrivacyPolicyLink />
      </div>
      <div id={id}>
        <p>{children}</p>
        <dl>
          <div><dt>{labels.required}</dt><dd>{notice.required}</dd></div>
          <div><dt>{labels.optional}</dt><dd>{notice.optional}</dd></div>
          <div><dt>{labels.period}</dt><dd>{notice.period}</dd></div>
        </dl>
        <p>{notice.refusal} {labels.office}</p>
      </div>
    </div>
  )
}
