import { describe, expect, it } from 'vitest'
import { outOfView } from './outOfView'

/** Rows of 52px, 8px apart. */
const rows = (count: number, scrolled = 0) =>
  Array.from({ length: count }, (_, n) => ({ top: n * 60 - scrolled, bottom: n * 60 + 52 - scrolled }))
const view = { top: 0, bottom: 112 }

describe('outOfView', () => {
  it('is nothing when every row fits', () => {
    expect(outOfView(rows(2), view)).toEqual({ above: 0, below: 0 })
    expect(outOfView([], view)).toEqual({ above: 0, below: 0 })
  })

  it('counts the rows above and below', () => {
    expect(outOfView(rows(5), view)).toEqual({ above: 0, below: 3 })
    expect(outOfView(rows(5, 60), view)).toEqual({ above: 1, below: 2 })
    expect(outOfView(rows(5, 180), view)).toEqual({ above: 3, below: 0 })
  })

  it('counts a row that is cut only when less than half of it shows', () => {
    expect(outOfView(rows(3, 20), view)).toEqual({ above: 0, below: 1 })
    expect(outOfView(rows(3, 30), view)).toEqual({ above: 1, below: 1 })
    expect(outOfView(rows(3, 40), view)).toEqual({ above: 1, below: 0 })
  })

  it('counts several rows of the same height each', () => {
    const [first, second] = rows(2, 60)
    expect(outOfView([first!, first!, second!], view)).toEqual({ above: 2, below: 0 })
  })
})
