import { describe, expect, it } from 'vitest'
import type { DayTable } from './reservations'
import { fitOf, freeTables, suggestTable } from './reservationTables'

const table = (id: number, seats: number, [lunch, dinner]: [number | null, number | null] = [null, null]): DayTable => ({
  id,
  name: `Mesa ${id}`,
  seats,
  heldBy: { lunch, dinner },
})
const ids = (tables: { id: number }[]) => tables.map(({ id }) => id)

describe('freeTables', () => {
  const tables = [table(1, 4), table(4, 6, [null, 7]), table(5, 6, [8, null])]

  it('leaves out the ones that someone has for that shift', () => {
    expect(ids(freeTables(tables, 'dinner'))).toEqual([1, 5])
    expect(ids(freeTables(tables, 'lunch'))).toEqual([1, 4])
  })

  it('offers its own to the reservation that has it', () => {
    expect(ids(freeTables(tables, 'dinner', { reservation: 7 }))).toEqual([1, 4, 5])
  })
})

describe('suggestTable', () => {
  const free = [table(1, 4), table(2, 8), table(3, 6), table(4, 6)]

  it('is the smallest one where everyone fits, the first between equals', () => {
    expect(ids(suggestTable(free, 5))).toEqual([3])
    expect(ids(suggestTable(free, 7))).toEqual([2])
  })

  it('is the first one when nobody said how many', () => expect(ids(suggestTable(free, undefined))).toEqual([1]))
  it('is none when nobody fits at one table', () => expect(suggestTable(free, 12)).toEqual([]))
  it('is none when there is none', () => expect(suggestTable([], undefined)).toEqual([]))
})

describe('fitOf', () => {
  const [four, five] = [table(4, 6), table(5, 6)]

  it('says how many seats are missing until everyone fits', () => {
    expect(fitOf([four, five], [four], 12)).toEqual({ kind: 'missing', seats: 6 })
    expect(fitOf([four, five], [four, five], 12)).toEqual({ kind: 'fits', seats: 12 })
  })

  it('says to choose more than one when no table is large enough', () => {
    expect(fitOf([four, five], [], 12)).toEqual({ kind: 'joinTables' })
  })

  it('says nothing when one table is enough and none is chosen, or when nobody said how many', () => {
    expect(fitOf([four, five], [], 6)).toBeUndefined()
    expect(fitOf([four, five], [four], undefined)).toBeUndefined()
    expect(fitOf([], [], 6)).toBeUndefined()
  })
})
