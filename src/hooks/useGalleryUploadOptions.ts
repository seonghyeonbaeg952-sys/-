import { useEffect, useState } from 'react'
import { loadGalleryUploadOptions, type GalleryUploadOptions } from '../lib/galleryUploadOptions'

const unavailable = '기존 앨범을 불러오지 못했습니다.'

export function useGalleryUploadOptions() {
  const [options, setOptions] = useState<GalleryUploadOptions>()
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let current = true
    void loadGalleryUploadOptions().then(result => {
      if (!current) return
      if (result.data) setOptions(result.data)
      else setLoadError(unavailable)
    }).catch(() => { if (current) setLoadError(unavailable) })
    return () => { current = false }
  }, [reload])

  function retry() {
    setOptions(undefined)
    setLoadError('')
    setReload(value => value + 1)
  }

  return { options, loadError, retry }
}
