/** Match Korean names regardless of spacing, compatibility width and Latin case. */
export function normalizePublicSearch(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/\s+/gu, '')
}
