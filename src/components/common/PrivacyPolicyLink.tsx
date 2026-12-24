import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import './PrivacyPolicyLink.css'

const labels = {
  ko: { title: '개인정보 처리방침', newTab: '새 탭에서 열기' },
  en: { title: 'Privacy Policy', newTab: 'opens in a new tab' },
}

export function PrivacyPolicyLink({ className }: { className?: string }) {
  const { language, href } = useSampleLanguage()
  const label = labels[language]
  return (
    <a
      className={['privacy-policy-link', className].filter(Boolean).join(' ')}
      href={href('/privacy')}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label.title} (${label.newTab})`}
      title={label.newTab}
    >
      <span>{label.title}</span>
      <span aria-hidden="true">→</span>
    </a>
  )
}
