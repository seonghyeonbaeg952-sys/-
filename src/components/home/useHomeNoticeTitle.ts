import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'

/** Only the notice list used these older defaults. Concert notes keep their title. */
export function useHomeNoticeTitle(value?: string) {
  const { translate } = useSampleLanguage()
  if (value === undefined || value === '프로그램 노트' || value === 'Programme notes' || value === '공지사항') {
    return translate('공지사항')
  }
  return value
}
