import { vi } from 'vitest'

/** One call to `animate`, which jsdom doesn't have. */
export interface Motion {
  element: HTMLElement
  keyframes: Keyframe[]
  options: KeyframeAnimationOptions
  cancelled: boolean
  onfinish?: () => void
  oncancel?: () => void
}

/** Turns motion on and collects every animation that starts from here. */
export function watchMotions(): Motion[] {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  const motions: Motion[] = []
  HTMLElement.prototype.animate = function (this: HTMLElement, keyframes, options) {
    const motion = {
      element: this,
      keyframes: keyframes as Keyframe[],
      options: options as KeyframeAnimationOptions,
      cancelled: false,
      cancel: () => void (motion.cancelled = true),
    }
    motions.push(motion)
    return motion as unknown as Animation
  }
  return motions
}

/** Leaves jsdom as it was, without the copies whose animation never ended. */
export function stopWatchingMotions() {
  document.querySelectorAll('[data-leaving]').forEach((copy) => copy.remove())
  Reflect.deleteProperty(HTMLElement.prototype, 'animate')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
}

/** Gives elements a place on the screen, which jsdom doesn't. */
export const putPlaces = (placeOf: (element: Element) => DOMRect | undefined) =>
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return placeOf(this) ?? new DOMRect()
  })
