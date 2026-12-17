import { getNoticeExternalUrl, getNoticeUrlText } from './noticeResources'

/** Both the preview and the public CTA must reject unsafe legacy links. */
export function getPopupLink(value: unknown) {
  const href = getNoticeUrlText(value)
  if (!href) return null
  if (href.startsWith('/') && !href.startsWith('//')) return href
  if (href.startsWith('#') && href.length > 1) return href
  if (/^mailto:[^/?#@]+@[^/?#@]+(?:\?.*)?$/i.test(href)) return href
  if (/^tel:\+?(?=[().-]*\d)[\d().-]+(?:;ext=\d+)?$/i.test(href)) return href
  return getNoticeExternalUrl(href)
}
