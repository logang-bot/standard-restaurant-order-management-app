/** Marks what is only seen going away. It has no CSS animations
 *  (src/styles/motion.css), which would start again in a copy. */
const LEAVING = 'data-leaving'

/** A copy of something that left the page, to be seen going away. Nobody can
 *  click it, reach it with the keyboard or hear it. */
export function leavingCopy(element: HTMLElement): HTMLElement {
  const copy = element.cloneNode(true) as HTMLElement
  for (const part of [copy, ...copy.querySelectorAll('[id]')]) part.removeAttribute('id')
  copy.removeAttribute('role')
  copy.setAttribute(LEAVING, '')
  copy.setAttribute('aria-hidden', 'true')
  copy.setAttribute('inert', '')
  copy.style.pointerEvents = 'none'
  return copy
}

/** Animates a copy that is in the page, and takes it away at the end. */
export function animateAway(copy: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
  const animation = copy.animate(keyframes, { fill: 'forwards', ...options })
  animation.onfinish = animation.oncancel = () => copy.remove()
}
