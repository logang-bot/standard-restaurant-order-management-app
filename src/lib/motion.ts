/** Whether the operating system asks for less motion. The styles turn every
 *  animation off by themselves (src/index.css); this is for the rest. */
export const reducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches
