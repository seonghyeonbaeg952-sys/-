// Sibling panels can preview a selected file until the field replaces or releases it.
const active = new Set<string>()

export function createImagePreview(file: File) {
  const url = URL.createObjectURL(file)
  active.add(url)
  return url
}

export function releaseImagePreview(url: string) {
  if (active.delete(url)) URL.revokeObjectURL(url)
}

export function stagedImagePreview(value: string) {
  return active.has(value) ? value : undefined
}
