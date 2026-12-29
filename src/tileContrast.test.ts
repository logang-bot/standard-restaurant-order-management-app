import { describe, expect, it } from 'vitest'
import { contrast, type Color } from './test/colors'
import { themeOf } from './test/themes'
import { tileAt, type TileColors } from './test/tileSurface'

const CATEGORIES = ['orange', 'red', 'mustard', 'brown', 'blue', 'purple', 'green', 'pink']
/** From the smallest tile to one alone in a wide window. */
const SIZES = [
  [150, 108],
  [210, 150],
  [300, 210],
  [640, 210],
] as const
const STEPS = Array.from({ length: 21 }, (_, i) => i / 20)

/** Every colour that is behind some text of a tile. */
function surfaces(colors: TileColors): Color[] {
  return SIZES.flatMap(([width, height]) =>
    STEPS.flatMap((x) => STEPS.map((y) => tileAt({ x: x * width, y: y * height, width, height }, colors))),
  )
}

describe.each([':root', '.dark'])('a tile in %s', (selector) => {
  const { color, value } = themeOf(selector)
  const share = (name: string) => Number(/^(\d+)%$/.exec(value(name))![1]) / 100

  // Its name, its price and its category are all in this colour.
  it.each(CATEGORIES)('of a %s category can be read all over', (category) => {
    const everywhere = surfaces({
      card: color('card'),
      category: color(`category-${category}`),
      gold: color('gold-2'),
      glow: share('tile-glow'),
      tint: share('tile-tint'),
      foot: share('tile-foot'),
    })
    const worst = Math.min(...everywhere.map((surface) => contrast(color('card-foreground'), surface)))
    expect(worst).toBeGreaterThanOrEqual(4.5)
  })
})
