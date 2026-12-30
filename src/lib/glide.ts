import { EASE_OUT } from './motion'

const PIECE = '[data-glides]'
const GLIDING = { duration: 420, easing: EASE_OUT }
const running = new WeakMap<HTMLElement, Animation>()

/** Where each piece that glides is seen. */
export type Places = Map<HTMLElement, DOMRect>

interface Step {
  from: DOMRect
  to: DOMRect
}

/** Of what has `data-glides`, also halfway through an earlier glide. With `move` a
 *  piece only changes its place. With `resize` it is also stretched, so it can't
 *  have any text. */
export const placesIn = (root: HTMLElement): Places =>
  new Map([...root.querySelectorAll<HTMLElement>(PIECE)].map((piece) => [piece, piece.getBoundingClientRect()]))

/** Shows each piece going from where it was to where it is. The page already has
 *  its final layout, so nothing waits for this. What is out of view at both ends
 *  stays there: a long menu would make the rest slow. */
export function glideFrom(before: Places, root: HTMLElement) {
  for (const piece of before.keys()) running.get(piece)?.cancel()
  const now = placesIn(root)
  const view = root.getBoundingClientRect()
  for (const [piece, step] of stepsBetween(before, now)) {
    if (isIn(view, step.from) || isIn(view, step.to)) glide(piece, step, stepOfHolder(piece, before, now))
  }
}

const stepsBetween = (before: Places, now: Places) =>
  [...now].flatMap(([piece, to]) => {
    const from = before.get(piece)
    return from ? [[piece, { from, to }] as const] : []
  })

const isIn = (view: DOMRect, place: DOMRect) => place.top < view.bottom && place.bottom > view.top

/** Of the piece that this one is part of, which takes it along. */
function stepOfHolder(piece: HTMLElement, before: Places, now: Places): Step | undefined {
  const holder = piece.parentElement?.closest<HTMLElement>(PIECE)
  const [from, to] = holder ? [before.get(holder), now.get(holder)] : []
  return from && to && { from, to }
}

function glide(piece: HTMLElement, step: Step, holder: Step | undefined) {
  const [own, taken] = [distanceOf(step), holder ? distanceOf(holder) : { x: 0, y: 0 }]
  const [x, y] = [own.x - taken.x, own.y - taken.y]
  const stretch = piece.dataset.glides === 'resize' ? stretchOf(step) : ''
  if (!x && !y && !stretch) return
  const start = { transform: `translate(${x}px, ${y}px)${stretch}`, transformOrigin: '0 0' }
  running.set(piece, piece.animate([start, { ...start, transform: 'none' }], GLIDING))
}

const distanceOf = ({ from, to }: Step) => ({ x: from.left - to.left, y: from.top - to.top })

function stretchOf({ from, to }: Step) {
  const isSame = from.width === to.width && from.height === to.height
  return isSame || !to.width || !to.height ? '' : ` scale(${from.width / to.width}, ${from.height / to.height})`
}
