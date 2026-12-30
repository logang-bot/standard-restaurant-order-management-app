/** Quick at the start and slow at the end, for what takes its place. */
export const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)'

/** Whether the operating system asks for less motion. The styles turn every
 *  animation off by themselves (src/styles/motion.css); this is for the rest. */
export const reducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Whether something may be animated from here. */
export const canMove = (element: Element) => !reducedMotion() && typeof element.animate === 'function'
