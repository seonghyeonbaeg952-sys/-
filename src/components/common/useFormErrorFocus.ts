import { useLayoutEffect, useRef } from 'react'

/** Focus once per failed attempt, after React has rendered the field messages.
 * The visual order can differ from the validator's object key order. */
export function useFormErrorFocus() {
  const pending = useRef<HTMLFormElement | null>(null)
  useLayoutEffect(() => {
    const form = pending.current
    if (!form) return
    pending.current = null
    const field = form.querySelector<HTMLElement>(
      ':is(input, select, textarea, [role="group"])[aria-invalid="true"]',
    )
    if (!field) return
    const details = field.closest('details')
    if (details) details.open = true
    field.focus({ preventScroll: true })
    // Keep a nearby summary visible too, unless it would push the field
    // into the lower half of the viewport where a keyboard may cover it.
    const summary = form.querySelector<HTMLElement>(':scope > [role="alert"]')
    const room = (window.visualViewport?.height ?? window.innerHeight) / 2
    const distance = summary ? field.getBoundingClientRect().top - summary.getBoundingClientRect().top : 0
    const anchor = summary && distance > 0 && distance < room ? summary : field
    anchor.scrollIntoView({ behavior: 'instant', block: 'start' })
  })
  return (form: HTMLFormElement) => { pending.current = form }
}
