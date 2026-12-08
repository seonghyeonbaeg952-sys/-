import { useEffect, useMemo, useState } from 'react'

import { getJoinApplicationAttachment, joinApplicationAttachmentMarkers } from '../../../lib/joinApplications'
import { getSignedStorageUrl } from '../../../lib/storage'

const photoLoadError = '사진을 불러오지 못했습니다. 다시 시도하거나 사진 칸을 비워 인쇄할 수 있습니다.'
const externalPhotoError = '외부 링크 사진은 상세에서 별도로 확인해 주세요. 사진 칸을 비워 인쇄할 수 있습니다.'
const rasterTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])

type PhotoRequest = { applicationId: string; path: string }
type PhotoResult = { request: PhotoRequest; url: string | null; error: string | null }

async function loadPrintPhoto({ applicationId, path }: PhotoRequest, signal: AbortSignal) {
  if (path === joinApplicationAttachmentMarkers.photo) {
    const result = await getJoinApplicationAttachment(applicationId, 'photo')
    return result.data?.blob ?? null
  }

  const result = await getSignedStorageUrl(path, 'join-application-files')
  if (!result.data || signal.aborted) return null

  const response = await fetch(result.data, { redirect: 'error', referrerPolicy: 'no-referrer', signal })
  if (!response.ok) return null

  const blob = await response.blob()
  return rasterTypes.has(blob.type) ? blob : null
}

export function useJoinApplicationPrintPhoto(applicationId: string, path: string | null, enabled: boolean) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<PhotoResult | null>(null)
  const isExternal = Boolean(path && path !== joinApplicationAttachmentMarkers.photo
    && /^(?:[a-z][a-z0-9+.-]*:|[\\/]{2})/i.test(path))
  const request = useMemo(() => enabled && path && !isExternal
    ? { applicationId, path, attempt }
    : null, [applicationId, attempt, enabled, isExternal, path])
  const activeResult = result?.request === request ? result : null

  useEffect(() => {
    if (!request) return

    const controller = new AbortController()
    let objectUrl: string | null = null

    function releaseUrl() {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
      objectUrl = null
    }

    const timeout = setTimeout(() => {
      controller.abort()
      releaseUrl()
      setResult({ request, url: null, error: photoLoadError })
    }, 15000)

    async function preparePhoto(currentRequest: PhotoRequest) {
      try {
        const blob = await loadPrintPhoto(currentRequest, controller.signal)
        if (controller.signal.aborted) return
        if (!blob) throw new Error(photoLoadError)

        objectUrl = URL.createObjectURL(blob)
        const image = new Image()
        image.src = objectUrl
        await image.decode()

        if (!controller.signal.aborted) {
          setResult({ request: currentRequest, url: objectUrl, error: null })
        }
      } catch {
        releaseUrl()
        if (!controller.signal.aborted) {
          setResult({ request: currentRequest, url: null, error: photoLoadError })
        }
      } finally {
        clearTimeout(timeout)
      }
    }

    void preparePhoto(request)
    return () => {
      clearTimeout(timeout)
      controller.abort()
      releaseUrl()
    }
  }, [request])

  return {
    photoUrl: activeResult?.url ?? null,
    photoLoading: Boolean(request && !activeResult),
    photoError: enabled && isExternal ? externalPhotoError : activeResult?.error ?? null,
    canRetryPhoto: Boolean(activeResult?.error),
    retryPhoto: () => setAttempt(previousAttempt => previousAttempt + 1),
  }
}
