import { invalidatePublicDataCache } from '../hooks/usePublicData'
import type { GalleryRow } from '../types/cms'
import { getSupabaseClientSafe } from './auth'
import { writeGalleryCategory } from './galleryCategory'

type Selection = Pick<GalleryRow, 'id' | 'category'>
type EditResult = { savedIds: string[]; failures: Array<{ id: string; error: string }> }

// UUIDs are sent in the query string. Bound each request even for large albums.
const chunkSize = 25
const permissionError = '로그인 상태와 관리자 권한을 확인해 주세요.'
const connectionError = '저장 여부를 확인하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.'
const staleError = '사진이 삭제되었거나 분류가 바뀌었습니다. 목록을 새로고침한 뒤 다시 선택해 주세요.'

function requestError(error: unknown) {
  if (error && typeof error === 'object' && 'code' in error &&
      ['42501', 'PGRST301', 'PGRST303'].includes(String(error.code))) return permissionError
  return connectionError
}

export async function updateGalleryCategories(
  rows: readonly Selection[],
  destination: { parent: string; album: string },
): Promise<EditResult> {
  const selected = new Map(rows.map(row => [row.id, row.category]))
  if (!selected.size) return { savedIds: [], failures: [] }
  const { parent, album } = destination
  const client = getSupabaseClientSafe().data
  if (!parent.trim() || !album.trim() || !client) {
    const error = client ? '대분류와 앨범 이름을 모두 입력해 주세요.' : '갤러리에 연결할 수 없습니다. 연결 설정을 확인해 주세요.'
    return { savedIds: [], failures: Array.from(selected.keys(), id => ({ id, error })) }
  }

  const category = writeGalleryCategory(parent, album)
  const groups = new Map<string | null, string[]>()
  for (const [id, previous] of selected) {
    const group = groups.get(previous) ?? []
    group.push(id)
    groups.set(previous, group)
  }

  const errors = new Map<string, string>()
  for (const [previous, ids] of groups) {
    for (let offset = 0; offset < ids.length; offset += chunkSize) {
      let pending = ids.slice(offset, offset + chunkSize)
      try {
        // Match the original value as well as the IDs so edits by another admin survive.
        if (previous !== category) {
          const query = client.from('gallery').update({ category }).in('id', pending)
          const guarded = previous === null ? query.is('category', null) : query.eq('category', previous)
          const updated = await guarded.select('id')
          if (updated.error) throw updated.error
          const saved = new Set(updated.data.map(row => row.id))
          pending = pending.filter(id => !saved.has(id))
        }
        if (!pending.length) continue

        // A previous attempt may have committed even if its response was lost.
        const current = await client.from('gallery').select('id,category').in('id', pending)
        if (current.error) throw current.error
        const actual = new Map(current.data.map(row => [row.id, row.category]))
        for (const id of pending) {
          if (actual.get(id) !== category) {
            errors.set(id, actual.get(id) === previous ? permissionError : staleError)
          }
        }
      } catch (error) {
        for (const id of pending) errors.set(id, requestError(error))
      }
    }
  }
  const savedIds = Array.from(selected.keys()).filter(id => !errors.has(id))
  if (savedIds.length) invalidatePublicDataCache()
  return { savedIds, failures: Array.from(errors, ([id, error]) => ({ id, error })) }
}
