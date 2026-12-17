import type { Location } from 'react-router'
import type { ContactFormValues } from '../contact/contactFormModel'
import type { JoinApplicationValues } from '../join/joinApplicationModel'

export type PublicDraft = 'application' | 'inquiry' | 'pledge'

export function hasApplicationEdits(values: JoinApplicationValues) {
  const { desired_parts, photo_file, recommendation_file, paper_fields, ...fields } = values
  return Boolean(photo_file || recommendation_file || desired_parts.length)
    || Object.values(paper_fields ?? {}).some(value => value.trim())
    || Object.entries(fields).some(([key, value]) =>
      key !== 'website' && (typeof value === 'string' ? value.trim() : value))
}

export function hasInquiryEdits(values: ContactFormValues, initialType: ContactFormValues['type']) {
  return values.type !== initialType || values.privacy_agreed ||
    [values.name, values.email, values.phone, values.title, values.message].some(value => value.trim())
}

/** Block only when navigation would unmount the edited form. Query changes
 * such as language switching and in-page anchors preserve its React state. */
export function losesDraft(draft: PublicDraft, next: Pick<Location, 'pathname' | 'search' | 'hash'>) {
  const path = next.pathname.replace(/\/+$/, '')
  const section = new URLSearchParams(next.search).get('section')
  if (draft === 'application') {
    return path !== '/join' || (section !== 'contact' && next.hash !== '#application')
  }
  // These legacy redirects replace ContactContent, including the hidden inquiry.
  if (path !== '/contact' || section === 'join' || (section === 'support' && next.hash === '#form')) return true
  return draft === 'pledge' && section !== 'support'
}
