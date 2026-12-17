import { useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'

import { useSampleLanguage } from '../../features/sample-language/useSampleLanguage'
import type { GalleryImage, Poster } from '../../types/content'
import { OptimizedImage } from '../common/OptimizedImage'
import { workflowCopy } from '../common/workflowCopy'
import { usePageCopy } from '../site-editor/usePageCopy'
import { useSiteEditor } from '../site-editor/useSiteEditor'
import '../../styles/gallery-image-panel.css'

type GalleryImagePanelProps = {
  item: GalleryImage | Poster
  onMove: (direction: 'next' | 'previous') => void
  count: number
}

type Gesture = { id: number; x: number; y: number; left: number; top: number; moved: boolean }
const imageTransform = { quality: 90, resize: 'contain' as const, width: 2200, widths: [760, 1440, 2200] }
const maxZoom = 3
const step = 0.5

function viewportCenter(canvas: HTMLDivElement) {
  return {
    x: (canvas.scrollLeft + canvas.clientWidth / 2) / canvas.scrollWidth,
    y: (canvas.scrollTop + canvas.clientHeight / 2) / canvas.scrollHeight,
  }
}

export function GalleryImagePanel({ item, onMove, count }: GalleryImagePanelProps) {
  const { copy } = useSiteEditor()
  const { translate } = useSampleLanguage()
  const t = usePageCopy('gallery')
  const [zoom, setZoom] = useState(1)
  const [status, setStatus] = useState(item.image_url.trim() ? 'loading' : 'unavailable')
  const canvasRef = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const focalPoint = useRef<{ x: number; y: number } | null>(null)
  const canvasId = useId()
  const ready = status === 'ready'
  const zoomed = zoom > 1
  const percentage = `${zoom * 100}%`

  // Size the scrollable surface to the photo itself, excluding any letterboxing.
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const image = canvas?.querySelector('img')
    if (!canvas || !image || !ready) return
    function fit() {
      if (!canvas || !image?.naturalWidth || !canvas.clientWidth || !canvas.clientHeight) return
      const scale = Math.min(canvas.clientWidth / image.naturalWidth, canvas.clientHeight / image.naturalHeight) * zoom
      const width = Math.round(image.naturalWidth * scale)
      const height = Math.round(image.naturalHeight * scale)
      canvas.style.setProperty('--photo-width', `${width}px`)
      canvas.style.setProperty('--photo-height', `${height}px`)
      canvas.scrollLeft = width * (focalPoint.current?.x ?? 0.5) - canvas.clientWidth / 2
      canvas.scrollTop = height * (focalPoint.current?.y ?? 0.5) - canvas.clientHeight / 2
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [ready, zoom])

  function zoomTo(value: number, point?: { x: number; y: number }) {
    const canvas = canvasRef.current
    const next = Math.min(maxZoom, Math.max(1, value))
    if (!canvas || !ready || next === zoom) return
    focalPoint.current = point ?? viewportCenter(canvas)
    setZoom(next)
  }

  function startGesture(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return
    const canvas = event.currentTarget
    canvas.setPointerCapture(event.pointerId)
    gesture.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      left: canvas.scrollLeft, top: canvas.scrollTop, moved: false,
    }
  }

  function moveGesture(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current
    if (!start || start.id !== event.pointerId) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.hypot(dx, dy) > 6) start.moved = true
    // Native scrolling handles touch inertia and bounds when magnified.
    if (zoomed && start.moved && event.pointerType !== 'touch') {
      event.currentTarget.scrollLeft = start.left - dx
      event.currentTarget.scrollTop = start.top - dy
    }
  }

  function finishGesture(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current
    if (!start || start.id !== event.pointerId) return
    gesture.current = null
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!zoomed && count > 1 && Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      onMove(dx < 0 ? 'next' : 'previous')
      return
    }
    if (start.moved || Math.hypot(dx, dy) > 6) return
    const box = event.currentTarget.querySelector('img')?.getBoundingClientRect()
    if (!box || start.x < box.left || start.x > box.right || start.y < box.top || start.y > box.bottom) return
    zoomTo(zoomed ? 1 : 2, { x: (start.x - box.left) / box.width, y: (start.y - box.top) / box.height })
  }

  return (
    <div className="gallery-viewer__media">
      <div
        aria-busy={status === 'loading'}
        aria-label={t('imagePreview')}
        className="gallery-viewer__canvas"
        data-ready={ready || undefined}
        data-zoomed={zoomed || undefined}
        id={canvasId}
        onDragStart={event => event.preventDefault()}
        onKeyDown={event => {
          if (event.ctrlKey || event.metaKey || event.altKey) return
          if (zoomed && event.key.startsWith('Arrow')) event.stopPropagation()
          if (event.key === '+' || event.key === '=') zoomTo(zoom + step)
          if (event.key === '-') zoomTo(zoom - step)
          if (event.key === '0') zoomTo(1)
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            if (!event.repeat) zoomTo(zoomed ? 1 : 2)
          }
        }}
        onLoadCapture={event => {
          const photo = event.target
          if (photo instanceof HTMLImageElement && photo.currentSrc) {
            event.currentTarget.style.setProperty('--viewer-light', `url(${JSON.stringify(photo.currentSrc)})`)
          }
          setStatus('ready')
        }}
        onLostPointerCapture={() => { gesture.current = null }}
        onPointerDown={startGesture}
        onPointerMove={moveGesture}
        onPointerUp={finishGesture}
        onScroll={event => { focalPoint.current = viewportCenter(event.currentTarget) }}
        ref={canvasRef}
        role="region"
        tabIndex={ready ? 0 : -1}
      >
        <OptimizedImage
          alt={'image_alt' in item ? item.image_alt : workflowCopy(translate, '{title} 포스터', { title: item.title })}
          className="gallery-viewer__image"
          fallbackLabel={copy('gallery', 'gallery.fixed.GalleryViewer.7f6db8b4d5', '이미지를 불러올 수 없습니다')}
          fallbackVariant="gallery"
          objectFit="contain"
          onError={() => { setStatus('unavailable'); setZoom(1) }}
          priority
          sizes={zoomed ? 'min(2200px, 300vw)' : 'min(1440px, 100vw)'}
          src={item.image_url}
          transform={imageTransform}
        />
      </div>
      <div className="gallery-viewer__zoom">
        <button aria-controls={canvasId} aria-label={t('zoomOut')} disabled={!ready || !zoomed} onClick={() => zoomTo(zoom - step)} title={t('zoomOut')} type="button">
          <span aria-hidden="true">−</span>
        </button>
        <button aria-controls={canvasId} aria-label={`${percentage} · ${t('zoomFit')}`} disabled={!ready} onClick={() => zoomTo(1)} title={t('zoomFit')} type="button">
          <span aria-live="polite" aria-atomic="true">{percentage}</span>
        </button>
        <button aria-controls={canvasId} aria-label={t('zoomIn')} disabled={!ready || zoom >= maxZoom} onClick={() => zoomTo(zoom + step)} title={t('zoomIn')} type="button">
          <span aria-hidden="true">+</span>
        </button>
      </div>
    </div>
  )
}
