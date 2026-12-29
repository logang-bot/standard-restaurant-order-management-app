import { mix, type Color } from './colors'

/** A place on a tile, and the tile's size, in px. */
export interface Spot {
  x: number
  y: number
  width: number
  height: number
}

export interface TileColors {
  card: Color
  category: Color
  gold: Color
  /** Each from 0 to 1. */
  glow: number
  tint: number
  foot: number
}

/** The colour of a tile at one place: the gradients of `tile` in src/index.css,
 *  from the one at the bottom to the one on top. */
export function tileAt(spot: Spot, colors: TileColors): Color {
  const { card, category, gold, glow, tint, foot } = colors
  const base = mix(category, card, tint * alongLinear(spot))
  const withFoot = mix(gold, base, foot * insideRadial(spot, { cx: 0.6, cy: 1.2, rx: 180, ry: 120 }))
  return mix(category, withFoot, glow * insideRadial(spot, { cx: 0.92, cy: 0.06, rx: 150, ry: 110 }))
}

/** How far along a `linear-gradient(160deg)` a place is, from 0 to 1: its
 *  distance along the angle, over the length that CSS gives to the gradient. */
function alongLinear({ x, y, width, height }: Spot) {
  const angle = (160 * Math.PI) / 180
  const [dx, dy] = [Math.sin(angle), -Math.cos(angle)]
  const length = Math.abs(width * dx) + Math.abs(height * dy)
  return ((x - width / 2) * dx + (y - height / 2) * dy) / length + 0.5
}

/** How strong a `radial-gradient` that ends at 72% is at a place, from 0 to 1. */
function insideRadial(spot: Spot, { cx, cy, rx, ry }: Record<'cx' | 'cy' | 'rx' | 'ry', number>) {
  const distance = Math.hypot((spot.x - cx * spot.width) / rx, (spot.y - cy * spot.height) / ry)
  return Math.max(0, 1 - distance / 0.72)
}
