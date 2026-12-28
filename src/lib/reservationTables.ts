import type { DayTable, ReservedTable, Shift } from './reservations'

const seatsOf = (tables: ReservedTable[]) => tables.reduce((sum, { seats }) => sum + seats, 0)

/** What counts as free for who asks, whoever has it. */
export interface Own {
  /** The one that is being changed. */
  reservation?: number
  /** IDs. */
  tables?: number[]
}

/** The tables that nobody has for a shift, or that are its `own`. */
export const freeTables = (tables: DayTable[], shift: Shift, own: Own = {}) =>
  tables.filter(({ id, heldBy }) => heldBy[shift] === null || heldBy[shift] === own.reservation || own.tables?.includes(id))

/** The smallest table where everyone fits, or the first one if nobody said how
 *  many. None when it would take more than one: which tables can be joined
 *  depends on the room. */
export function suggestTable<T extends ReservedTable>(free: T[], people: number | undefined): T[] {
  if (people === undefined) return free.slice(0, 1)
  const large = free.filter(({ seats }) => seats >= people)
  if (large.length === 0) return []
  return [large.reduce((best, table) => (table.seats < best.seats ? table : best))]
}

/** How well the chosen tables fit. */
export type Fit = { kind: 'fits'; seats: number } | { kind: 'missing'; seats: number } | { kind: 'joinTables' }

/** Nothing to say when nobody said how many people, or when one more click
 *  settles it. */
export function fitOf(free: ReservedTable[], chosen: ReservedTable[], people: number | undefined): Fit | undefined {
  if (people === undefined || free.length === 0) return undefined
  if (chosen.length === 0) return suggestTable(free, people).length === 0 ? { kind: 'joinTables' } : undefined
  const missing = people - seatsOf(chosen)
  return missing > 0 ? { kind: 'missing', seats: missing } : { kind: 'fits', seats: seatsOf(chosen) }
}
