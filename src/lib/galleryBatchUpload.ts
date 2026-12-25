import { invalidatePublicDataCache } from '../hooks/usePublicData'
import type { GalleryRow } from '../types/cms'
import { createRow, getRowById } from './cms'
import { writeGalleryCategory } from './galleryCategory'
import { getPublicImageUrl, uploadImage } from './storage'

export type GalleryBatchSettings = {
  parent: string
  album: string
  isVisible: boolean
  takenAt?: string
  relatedConcertId?: string
  description?: string
}

export type GalleryUploadStage = 'uploading' | 'saving'
export type GalleryUploadReceipt = { id: string; path: string; publicUrl: string }

type PhotoUpload = {
  file: File
  title: string
  displayOrder: number
  settings: GalleryBatchSettings
  receipt?: GalleryUploadReceipt
  onStage?: (stage: GalleryUploadStage) => void
}

type PhotoResult =
  | { data: GalleryRow; error: null; receipt: GalleryUploadReceipt }
  | { data: null; error: string; receipt?: GalleryUploadReceipt }

function saveError(message?: string | null) {
  if (message?.includes('관리자 권한')) return '관리자 권한을 확인한 뒤 다시 저장해 주세요.'
  return '사진은 업로드됐지만 갤러리 저장을 확인하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.'
}

/** One operation per queue entry. Keep its receipt until the gallery row is confirmed. */
export async function uploadGalleryPhoto({
  file, title, displayOrder, settings, receipt, onStage,
}: PhotoUpload): Promise<PhotoResult> {
  if (!Number.isInteger(displayOrder) || displayOrder < -2147483648 || displayOrder > 2147483647) {
    return { data: null, error: '표시 순서를 정수 범위 안에서 입력해 주세요.', receipt }
  }

  try {
    if (receipt) {
      onStage?.('saving')
      if (!/^gallery\/[a-z0-9-]+\.(?:jpg|png|webp)$/i.test(receipt.path) ||
          getPublicImageUrl(receipt.path).data !== receipt.publicUrl) {
        return { data: null, error: '업로드한 사진의 주소를 확인할 수 없습니다. 갤러리 목록을 확인해 주세요.', receipt }
      }

      // A lost insert response can leave an already published photo. Reconcile by
      // the original ID without overwriting the row or deleting its storage object.
      const existing = await getRowById('gallery', receipt.id)
      if (existing.error) return { data: null, error: saveError(existing.error), receipt }
      if (existing.data) {
        if (existing.data.image_url !== receipt.publicUrl) {
          return { data: null, error: '등록된 사진이 변경됐습니다. 갤러리 목록을 확인해 주세요.', receipt }
        }
        invalidatePublicDataCache()
        return { data: existing.data, error: null, receipt }
      }
    } else {
      if (!globalThis.crypto?.randomUUID) {
        return { data: null, error: '안전한 연결에서만 사진을 등록할 수 있습니다. HTTPS로 접속해 주세요.' }
      }
      onStage?.('uploading')
      const id = crypto.randomUUID()
      const upload = await uploadImage({ folder: 'gallery', file })
      if (!upload.data) return { data: null, error: upload.error }
      receipt = { id, ...upload.data }
      onStage?.('saving')
    }

    const saved = await createRow('gallery', {
      id: receipt.id,
      image_url: receipt.publicUrl,
      title: title.trim() || settings.album.trim() || null,
      category: writeGalleryCategory(settings.parent, settings.album),
      description: settings.description?.trim() || null,
      related_concert_id: settings.relatedConcertId?.trim() || null,
      taken_at: settings.takenAt?.trim() || null,
      is_visible: settings.isVisible === true,
      display_order: displayOrder,
    })
    if (!saved.data) return { data: null, error: saveError(saved.error), receipt }
    invalidatePublicDataCache()
    return { data: saved.data, error: null, receipt }
  } catch {
    if (receipt) return { data: null, error: saveError(), receipt }
    return { data: null, error: '사진을 업로드하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.' }
  }
}
