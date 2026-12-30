const desktop = '(min-width: 768px) and (min-height: 561px) and (pointer: fine)'
const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
}

/** The popup travels with the page. Work in viewport coordinates while dragging. */
export function attachPopupMovement(dialog: HTMLDialogElement | null) {
  if (!dialog) return
  const mode = window.matchMedia(desktop)
  const controller = new AbortController()
  const options = { signal: controller.signal }
  let drag: { id: number; x: number; y: number; left: number; top: number } | undefined
  let moved = false

  function place(left: number, top: number) {
    if (!dialog) return
    const rect = dialog.getBoundingClientRect()
    const maxX = document.documentElement.clientWidth - rect.width - 12
    const maxY = window.innerHeight - rect.height - 12
    const header = document.querySelector('.home-v4-sample-header')?.getBoundingClientRect().bottom ?? 0
    dialog.style.left = Math.max(12, Math.min(left, maxX)) + window.scrollX + 'px'
    dialog.style.top = Math.min(maxY, Math.max(top, header + 8, 12)) + window.scrollY + 'px'
    dialog.style.right = 'auto'
  }

  dialog.addEventListener('pointerdown', event => {
    moved = false
    if (!mode.matches || event.pointerType !== 'mouse' || event.button !== 0 || !event.isPrimary) return
    const target = event.target
    if (!(target instanceof Element) || target.closest('.popup-notice__close')) return
    const handle = target.closest('.popup-notice__image-link, .popup-notice__image, .popup-notice__bar, .popup-notice__move')
    if (!handle) return
    const { left, top } = dialog.getBoundingClientRect()
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left, top }
    handle.setPointerCapture(event.pointerId)
  }, options)

  dialog.addEventListener('dragstart', event => { if (drag) event.preventDefault() }, options)
  dialog.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!moved && Math.hypot(dx, dy) < 5) return
    moved = true
    dialog.dataset.dragging = 'true'
    place(drag.left + dx, drag.top + dy)
  }, options)

  const stop = () => {
    drag = undefined
    delete dialog.dataset.dragging
  }
  dialog.addEventListener('lostpointercapture', stop, options)
  dialog.addEventListener('pointercancel', stop, options)
  dialog.addEventListener('pointerup', stop, options)
  dialog.addEventListener('click', event => {
    // Only the click synthesized at the end of a drag is suppressed.
    if (moved && event.detail > 0) {
      moved = false
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if (!mode.matches || !(event.target instanceof Element) || !event.target.closest('.popup-notice__move')) return
    const rect = dialog.getBoundingClientRect()
    place(rect.left + rect.width / 2 > window.innerWidth / 2 ? 20 : window.innerWidth - rect.width - 20, rect.top)
  }, { ...options, capture: true })
  dialog.addEventListener('keydown', event => {
    if (!mode.matches || !(event.target instanceof Element) || !event.target.closest('.popup-notice__move')) return
    const delta = arrows[event.key]
    if (!delta) return
    event.preventDefault()
    const rect = dialog.getBoundingClientRect()
    place(rect.left + delta[0] * 24, rect.top + delta[1] * 24)
  }, options)

  window.addEventListener('resize', () => {
    stop()
    dialog.style.removeProperty('left')
    dialog.style.removeProperty('top')
    dialog.style.removeProperty('right')
  }, options)
  return () => controller.abort()
}
