import { useLayoutEffect, useRef, type RefObject } from 'react'
import { reducedMotion } from '@/lib/motion'

const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)'

interface Place {
  /** In the list, so neither scrolling nor an animation changes it. */
  top: number
  status: string | undefined
}

/**
 * Shows what changed in a list of orders: the rows slide to their new place,
 * the ones that leave fade out, and a new status is marked. The rows are
 * already where they belong, so nothing waits for it.
 *
 * The list has to be in a positioned element, and its rows say their
 * `data-status`. `still` is for a list that changes for another reason.
 */
export function useSlide(list: RefObject<HTMLUListElement | null>, still = false) {
  const before = useRef<{ places: Map<HTMLElement, Place>; width: number; still: boolean }>(undefined)

  // After every render: a note or a dish more can move the rows too.
  useLayoutEffect(() => {
    const parent = list.current?.parentElement
    if (!list.current || !parent) return
    const rows = [...list.current.children] as HTMLElement[]
    const places = new Map(rows.map((row) => [row, { top: row.offsetTop, status: row.dataset.status }]))
    const width = parent.offsetWidth
    const last = before.current
    before.current = { places, width, still }
    if (!last || reducedMotion() || typeof parent.animate !== 'function') return

    // With another width every text takes other lines, and no order moved.
    const slides = !still && !last.still && width === last.width
    for (const [row, { top, status }] of places) {
      const from = last.places.get(row)
      if (!from) continue
      if (status !== from.status) mark(row, status)
      if (slides && top !== from.top) {
        row.animate([{ transform: `translateY(${from.top - top}px)` }, { transform: 'none' }], {
          duration: 420,
          easing: EASE_OUT,
        })
      }
    }
    if (!slides) return
    for (const [row, { top }] of last.places) {
      if (!places.has(row)) fadeOut(row, top, parent)
    }
  })
}

/** A ring in the colour of the new status, and a pop of its badge. */
function mark(row: HTMLElement, status: string | undefined) {
  const color = getComputedStyle(row).getPropertyValue(`--status-${status}-dot`)
  row.firstElementChild?.animate(
    [{ boxShadow: `0 0 0 3px ${color}` }, { boxShadow: '0 0 0 3px transparent' }],
    { duration: 900, easing: 'ease-out' },
  )
  row.querySelector('[data-badge]')?.animate(
    [{ transform: 'scale(0.6)' }, { transform: 'scale(1.12)', offset: 0.6 }, { transform: 'none' }],
    { duration: 360, easing: EASE_OUT },
  )
}

/** Leaves a copy where the row was, which nobody can click or read. */
function fadeOut(row: HTMLElement, top: number, parent: HTMLElement) {
  const copy = row.firstElementChild?.cloneNode(true) as HTMLElement | undefined
  if (!copy) return
  for (const element of [copy, ...copy.querySelectorAll('[id]')]) element.removeAttribute('id')
  copy.setAttribute('aria-hidden', 'true')
  copy.setAttribute('inert', '')
  Object.assign(copy.style, { position: 'absolute', top: `${top}px`, left: '0', right: '0', margin: '0' })
  parent.append(copy)
  const animation = copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-in' })
  animation.onfinish = animation.oncancel = () => copy.remove()
}
