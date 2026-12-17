/** Keep complete works and use a whole paragraph when a programme is pending. */
export function buildBrochurePreview(description: string, program: string[], english: boolean) {
  const works = program.map(item => item.trim()).filter(Boolean)
  const paragraphs = description.trim().split(/\n\s*\n/u)
  const note = paragraphs.find(text => text.trim() && text.length <= 300)
  return {
    program: works,
    note: note || (english ? 'Programme to be announced.' : '곡목은 추후 안내합니다.'),
  }
}
