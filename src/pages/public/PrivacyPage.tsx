import { SeoHead } from '../../components/common/SeoHead'
import { mockSiteSettings } from '../../constants/mockData'
import { applicationPrivacy } from '../../content/applicationPrivacy'
import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import { useContactData } from '../../hooks/usePublicData'
import '../../styles/privacy-page.css'

export default function PrivacyPage() {
  const { language, href } = useSampleLanguage()
  const { siteSettings } = useContactData().data
  const phone = siteSettings.phone?.trim() || mockSiteSettings.phone
  const email = siteSettings.email?.trim()
  const text = (ko: string, en: string) => language === 'en' ? en : ko
  const application = applicationPrivacy[language]
  const title = text('개인정보 처리방침', 'Privacy Policy')
  const description = text(
    '서울모테트청소년합창단이 홈페이지에서 받는 정보와 보관 기간, 열람·정정·삭제 요청 방법을 안내합니다.',
    'How Seoul Motet Youth Choir uses information received through this website, how long we keep it and how you can request access, correction or deletion.',
  )
  const records = [
    {
      name: text('입단지원서', 'Applications'),
      purpose: application.purpose,
      fields: application.fields + ' ' + application.optional,
      retention: application.retention,
    },
    {
      name: text('종교 정보', 'Religion'),
      purpose: text('기독교 정신을 바탕으로 교회음악을 배우고 노래하는 합창단의 입단 심사와 원서 작성에 사용합니다. 종교가 없으면 ‘무교’라고 작성할 수 있습니다.', 'We use this information to prepare and review applications to our choir, which studies and performs church music in the Christian tradition. If you have no religion, enter “None”.'),
      retention: application.religion,
    },
    {
      name: text('문의', 'Enquiries'),
      purpose: text('문의 내용을 확인하고 답변하기 위해 이름, 이메일, 문의 유형과 내용을 받습니다. 제목과 전화번호는 선택 사항입니다.', 'We use your name, email, enquiry type and message to respond. The subject and phone number are optional.'),
      retention: text('접수 후 1년간 보관합니다.', 'Kept for one year from receipt.'),
    },
    {
      name: text('후원 약정', 'Support pledges'),
      purpose: text('후원 상담과 약정 관리를 위해 이름, 후원 구분, 휴대전화번호, 이메일, 후원 금액과 서명자명을 받습니다. 작성한 경우 주소, 생년월일, 성별, 입금자명, 약정 날짜와 서명 이미지도 처리합니다.', 'To discuss and manage pledges, we use your name, donor type, mobile number, email, pledge amount and signer’s name. We also process your address, birth date, gender, depositor name, pledge date and signature image if supplied.'),
      retention: text('후원 약정 관리가 끝날 때까지 보관합니다.', 'Kept until management of your pledge ends.'),
    },
  ]

  return (
    <article className="privacy-page">
      <SeoHead title={title} path="/privacy" description={description} />
      <div className="privacy-page__body">
        <header>
          <p>{text('서울모테트청소년합창단', 'Seoul Motet Youth Choir')}</p>
          <h1>{title}</h1>
          <p>{description}</p>
          <p><time dateTime="2026-12-19">{text('2026년 12월 19일 개정·시행', 'Updated and effective December 19, 2026')}</time></p>
          <p>{text('입단 여부에 따른 종이 원서와 실물 첨부자료의 보관 기간을 명확히 했습니다.', 'We clarified how long we keep paper applications and physical attachments depending on whether the applicant joins the choir.')}</p>
        </header>
        <section>
          <h2>{text('수집 항목과 보관 기간', 'Information and retention')}</h2>
          <p>{text('각 양식에서 동의를 받아 아래 정보를 처리합니다. 동의는 거부할 수 있으나 필수 정보가 없으면 해당 신청이나 문의를 접수할 수 없습니다.', 'We request your consent on each form. You may refuse, but we cannot process a request without the required information.')}</p>
          <dl>
            {records.map(record => (
              <div key={record.name}>
                <dt>{record.name}</dt>
                <dd>
                  <p>{record.purpose}</p>
                  {record.fields && <p>{record.fields}</p>}
                  <p><strong>{record.retention}</strong></p>
                </dd>
              </div>
            ))}
          </dl>
          <p>{text('접수 확인, 중복 제출 방지와 부정 이용 방지를 위해 접수번호, 접수 시각, 동의 여부와 중복 확인용 식별값을 처리합니다. 이전에 제출한 자료는 당시 동의한 범위와 기간을 따릅니다.', 'We process receipt IDs, timestamps, consent status and duplicate checks to confirm requests and prevent misuse. Earlier submissions remain subject to the consent and retention terms in place at the time.')}</p>
        </section>
        <section>
          <h2>{text('아동과 보호자', 'Children and guardians')}</h2>
          <p>{text('만 14세 미만 지원자는 보호자와 함께 작성해 주세요. 신청 전에 사무국에 연락해 법정대리인 동의 절차를 확인해 주세요. 종교는 온라인으로 받지 않으며, 사무국이 법정대리인의 별도 동의를 확인한 뒤 종이 원서에 필수로 기재합니다.', 'Applicants under 14 should complete the form with a guardian and contact the office before applying to arrange consent. We do not collect their religion online. They must provide it on paper after the office verifies separate consent from a legal guardian.')}</p>
          <p>{text('보호자와 추천인의 정보를 적기 전에 해당 당사자에게 이용 목적과 보관 기간을 알려 주세요. 자유 서술란과 첨부파일에는 주민등록번호나 건강 정보 등 요청하지 않은 개인정보를 넣지 마세요.', 'Tell guardians and recommenders how their information will be used and kept before entering it. Please leave national ID numbers, health data and other unrequested personal details out of free text and files.')}</p>
        </section>
        <section>
          <h2>{text('제3자 제공과 처리 위탁', 'Sharing and service providers')}</h2>
          <p>{text('개인정보는 안내한 목적 안에서 사용합니다. 제3자 제공이 필요한 경우에는 별도 동의를 받거나 법령에서 허용하는 근거에 따릅니다.', 'We use personal information for the purposes described here. Sharing with third parties requires separate consent or another lawful basis.')}</p>
          <p>{text('홈페이지 제공에는 Vercel, 접수 데이터와 파일 보관 및 관리자 인증에는 Supabase를 이용합니다. 관리자 문자 알림에는 SOLAPI를 이용하며, 알림 요청에 지원서나 문의 본문은 포함하지 않습니다.', 'We use Vercel for hosting, Supabase for submissions, attachments and administrator authentication, and SOLAPI for staff notifications. Notifications do not include application or enquiry content.')}</p>
        </section>
        <section>
          <h2>{text('브라우저 저장과 외부 서비스', 'Browser storage and external services')}</h2>
          <p>{text('언어 설정과 ‘오늘 하루 보지 않기’ 선택을 브라우저에 저장할 수 있습니다. 브라우저의 사이트 데이터 설정에서 삭제하거나 차단할 수 있으며, 이 경우 선택이 유지되지 않을 수 있습니다.', 'Language preferences and dismissed notices may be stored in your browser. Clearing or blocking site data may reset these choices.')}</p>
          <p>{text('홈페이지나 외부 지도·영상·글꼴을 불러올 때 서비스 제공자에게 IP 주소와 브라우저 정보가 전송될 수 있습니다. 외부 서비스의 쿠키는 브라우저 설정에서 관리할 수 있습니다.', 'Loading the site, maps, video or fonts may send your IP address and browser details to service providers. You can manage third-party cookies in your browser.')}</p>
        </section>
        <section>
          <h2>{text('보호 조치와 파기', 'Protection and disposal')}</h2>
          <p>{text('접수 자료는 관리자 권한으로 접근을 제한하며 종교 정보는 별도로 보관합니다. 출력물은 담당자만 접근할 수 있도록 관리합니다.', 'Submission access is restricted to administrators. Religion is stored separately online. Access to printed records is limited to authorised staff.')}</p>
          <p>{text('보관 기간이 끝나거나 처리 목적을 달성해 더 이상 필요하지 않은 자료는 지체 없이 파기합니다. 전자 파일은 복구할 수 없도록 삭제하고 종이 문서는 분쇄하거나 소각합니다. 법령에 따라 보존할 자료는 따로 보관한 뒤 해당 기간이 끝나면 파기합니다.', 'When the retention period ends or the information is no longer needed, we erase electronic files beyond recovery and shred or incinerate paper records without delay. Records subject to legal retention duties are kept separately until that duty ends.')}</p>
        </section>
        <section>
          <h2>{text('권리 행사와 문의', 'Your rights and contacts')}</h2>
          <p>{text('본인이나 법정대리인은 사무국에 열람·정정·삭제·처리정지 또는 동의 철회를 요청할 수 있습니다. 본인이나 대리인임을 확인한 뒤 처리 결과 또는 제한 사유를 안내합니다.', 'You or your legal representative may request access, correction, deletion, restriction or withdrawal of consent. After verifying identity or authority, we will explain the outcome or any legal restrictions.')}</p>
          <address>
            <strong>{text('개인정보 문의 · 서울모테트청소년합창단 사무국', 'Privacy enquiries · Seoul Motet Youth Choir Office')}</strong>
            {phone && <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a>}
            {email && <a href={`mailto:${email}`}>{email}</a>}
            <a href={href('/contact?section=inquiry#form')}>{text('사무국에 문의하기', 'Contact the office')}</a>
          </address>
          <p>{text('개인정보 침해 상담은 국번 없이 118, 분쟁조정은 개인정보분쟁조정위원회 1833-6972로 문의하실 수 있습니다.', 'In Korea, call 118 for privacy concerns or 1833-6972 for the Personal Information Dispute Mediation Committee.')}</p>
          <p>{text('방침이 바뀌면 변경 내용과 적용일을 홈페이지에 안내합니다.', 'Changes and their effective dates will be announced on this website.')}</p>
        </section>
      </div>
    </article>
  )
}
