import { describe, expect, it } from 'vitest'
import { fitTiles } from './tiles'

const GAP = 12
/** What is left for the tiles, without padding, at 16px. */
const LAPTOP = [960, 440] as const // 1366 by 768
const SMALL = [380, 130] as const // 800 by 600

/** The size that each tile gets, and how much height all of them need. */
function laidOut(count: number, width: number, height: number, root = 16) {
  const fit = fitTiles(count, width, height, root)
  const gap = (GAP * root) / 16
  const rows = Math.ceil(count / fit.columns)
  return {
    ...fit,
    width: (width - (fit.columns - 1) * gap) / fit.columns,
    needed: rows * fit.height + (rows - 1) * gap,
  }
}

describe('fitTiles', () => {
  it.each([1, 3, 12])('shows %i dishes without scrolling on the laptop', (count) => {
    const tiles = laidOut(count, ...LAPTOP)
    expect(tiles.scroll).toBe(false)
    expect(tiles.needed).toBeLessThanOrEqual(LAPTOP[1])
    expect(tiles.width).toBeGreaterThanOrEqual(150)
  })

  it('makes the tiles smaller and adds columns when there are more', () => {
    const [few, many] = [laidOut(3, ...LAPTOP), laidOut(12, ...LAPTOP)]
    expect(many.columns).toBeGreaterThan(few.columns)
    expect(many.height).toBeLessThan(few.height)
  })

  it('never makes a tile taller than 210 or flat ones out of a single dish', () => {
    for (const count of [1, 2, 3]) expect(laidOut(count, 1900, 1000).height).toBeLessThanOrEqual(210)
    expect(laidOut(1, ...LAPTOP).height).toBe(210)
  })

  it('scrolls at the smallest size when they do not fit, and only then', () => {
    const tiles = laidOut(60, ...LAPTOP)
    expect(tiles).toMatchObject({ scroll: true, height: 108 })
    expect(tiles.width).toBeGreaterThanOrEqual(150)
    // At the smallest size there is room for 6 columns of 3 rows.
    expect(laidOut(18, ...LAPTOP).scroll).toBe(false)
    expect(laidOut(19, ...LAPTOP).scroll).toBe(true)
  })

  it('keeps at least one row of whole tiles in the smallest window', () => {
    expect(laidOut(2, ...SMALL)).toMatchObject({ scroll: false, columns: 2 })
    for (const count of [3, 12, 60]) {
      const tiles = laidOut(count, ...SMALL)
      expect(tiles).toMatchObject({ scroll: true, columns: 2, height: 108 })
      expect(tiles.width).toBeGreaterThanOrEqual(150)
    }
  })

  it('has larger minimums with a larger text size', () => {
    const tiles = laidOut(60, ...LAPTOP, 20)
    expect(tiles.height).toBe(135)
    expect(tiles.width).toBeGreaterThanOrEqual(187.5)
    expect(laidOut(12, ...LAPTOP, 20).height).toBeGreaterThanOrEqual(135)
  })

  it('never has more than 8 columns, or fewer than one', () => {
    for (const count of [1, 9, 60, 500]) {
      const { columns } = laidOut(count, 4000, 300)
      expect(columns).toBeGreaterThanOrEqual(1)
      expect(columns).toBeLessThanOrEqual(8)
    }
    expect(fitTiles(5, 0, 0, 16)).toMatchObject({ columns: 1, scroll: true })
    expect(fitTiles(5, 160, 400, 16).columns).toBe(1)
  })
})
