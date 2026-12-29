/** Red, green and blue, 0 to 255. */
export type Color = [number, number, number]

export const BLACK: Color = [0, 0, 0]
export const WHITE: Color = [255, 255, 255]

/** Reads `#rrggbb`. */
export function hex(value: string): Color {
  return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)) as Color
}

/** Reads `rgba(r, g, b, a)`, as it is seen over `behind`. */
export function rgbaOver(value: string, behind: Color): Color {
  const [r, g, b, alpha] = value.match(/[\d.]+/g)!.map(Number)
  return mix([r!, g!, b!], behind, alpha!)
}

/** `share` of `color` over `base`, as `color-mix` in sRGB. */
export function mix(color: Color, base: Color, share: number): Color {
  return color.map((channel, i) => channel * share + base[i]! * (1 - share)) as Color
}

/** From 1 to 21, as WCAG defines it. */
export function contrast(a: Color, b: Color) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high! + 0.05) / (low! + 0.05)
}

export function luminance(color: Color) {
  const [r, g, b] = color.map((channel) => linear(channel / 255))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
