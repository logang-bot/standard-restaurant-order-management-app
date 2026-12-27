/** Sizes at a 16px text size. They grow with it, or a two-line name would be
 *  cut on a system with larger text. */
const GAP = 12
const MIN_WIDTH = 150
/** A two-line name, the price and the category. */
const MIN_HEIGHT = 108
const MAX_HEIGHT = 210
const MAX_COLUMNS = 8
/** Not wider than this when the dishes scroll. */
const SCROLLING_WIDTH = 170

export interface TileFit {
  columns: number
  height: number
  gap: number
  /** They don't fit at the smallest size. */
  scroll: boolean
}

/**
 * The largest tiles that show `count` dishes at once in a space of `width` by
 * `height`. When not even the smallest ones fit, those, and the dishes scroll.
 */
export function fitTiles(count: number, width: number, height: number, rootFontSize: number): TileFit {
  const unit = rootFontSize / 16
  const gap = GAP * unit
  let best: TileFit | undefined
  let bestScore = 0
  for (let columns = 1; columns <= MAX_COLUMNS; columns++) {
    const tileWidth = (width - (columns - 1) * gap) / columns
    if (tileWidth < MIN_WIDTH * unit) break
    const rows = Math.ceil(count / columns)
    // Not too tall for its width, but a narrow tile still needs its minimum.
    const tallest = Math.min(MAX_HEIGHT * unit, Math.max(MIN_HEIGHT * unit, tileWidth * 0.7))
    const tileHeight = Math.min((height - (rows - 1) * gap) / rows, tallest)
    if (tileHeight < MIN_HEIGHT * unit) continue
    // By area, but width beyond twice the height adds nothing.
    const score = tileHeight * Math.min(tileWidth, tileHeight * 1.9)
    if (score > bestScore) {
      best = { columns, height: tileHeight, gap, scroll: false }
      bestScore = score
    }
  }
  if (best) return best
  const columns = Math.floor((width + gap) / (SCROLLING_WIDTH * unit + gap))
  return {
    columns: Math.min(MAX_COLUMNS, Math.max(1, columns)),
    height: MIN_HEIGHT * unit,
    gap,
    scroll: true,
  }
}
