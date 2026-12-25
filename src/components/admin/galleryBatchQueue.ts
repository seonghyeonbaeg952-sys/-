import { validateImageFile } from '../../lib/storage'
import { uploadGalleryPhoto, type GalleryBatchSettings, type GalleryUploadReceipt, type GalleryUploadStage } from '../../lib/galleryBatchUpload'

export type GalleryBatchItem = {
  key: string
  file: File
  status: 'pending' | GalleryUploadStage | 'saved' | 'failed'
  error?: string
  receipt?: GalleryUploadReceipt
}

export function selectGalleryFiles(items: readonly GalleryBatchItem[], selection: File[]) {
  const keys = new Set(items.map(item => item.key))
  const accepted: GalleryBatchItem[] = []
  const rejected: string[] = []
  for (const file of selection) {
    const key = JSON.stringify([file.name, file.size, file.lastModified])
    const { error } = validateImageFile(file)
    if (error || keys.has(key)) {
      rejected.push(`${file.name} · ${error || '이미 선택한 사진입니다.'}`)
      continue
    }
    keys.add(key)
    accepted.push({ key, file, status: 'pending' })
  }
  return { accepted, rejected }
}

export async function runGalleryBatch(
  items: readonly GalleryBatchItem[],
  settings: GalleryBatchSettings,
  firstOrder: number,
  signal: AbortSignal,
  update: (index: number, item: GalleryBatchItem) => void,
) {
  let cursor = 0
  let saved = 0
  async function worker() {
    while (!signal.aborted && cursor < items.length) {
      const index = cursor++
      const item = items[index]
      if (item.status === 'saved') continue
      const pending = { ...item, error: undefined }
      try {
        const result = await uploadGalleryPhoto({
          file: item.file,
          title: settings.album,
          displayOrder: firstOrder + index,
          settings,
          receipt: item.receipt,
          onStage: status => update(index, { ...pending, status }),
        })
        if (result.data) {
          saved++
          update(index, { ...pending, status: 'saved' })
        } else {
          update(index, { ...pending, status: 'failed', error: result.error, receipt: result.receipt ?? item.receipt })
        }
      } catch {
        update(index, { ...item, status: 'failed', error: '연결을 확인한 뒤 다시 시도해 주세요.' })
      }
    }
  }
  // Stop scheduling new files when paused. Let each in-flight storage/row pair finish.
  await Promise.all([worker(), worker()])
  return saved
}
