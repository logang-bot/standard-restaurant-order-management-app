import { useState } from 'react'
import type { ReservationFormState } from './useReservationForm'
import type { ReservedTable } from '@/lib/reservations'

const isIn = (tables: ReservedTable[], { id }: ReservedTable) => tables.some((table) => table.id === id)
const isSame = (a: ReservedTable[], b: ReservedTable[]) => a.length === b.length && a.every((table) => isIn(b, table))

/** The chosen tables that aren't free any more. The user's own choice says it by
 *  itself, but a suggestion moves on to another table: what it was is kept here,
 *  until the day, the time or the people change. */
export function useTakenTables({ state, when, tables }: ReservationFormState): ReservedTable[] {
  const { free, chosen, lost } = tables
  const question = [state.day, when.shift, state.people].join()
  const [before, setBefore] = useState({ question, chosen })
  const [taken, setTaken] = useState<ReservedTable[]>([])
  if (before.question !== question || !isSame(before.chosen, chosen)) {
    const isSuggestion = before.question === question && !state.tables
    setTaken(isSuggestion ? before.chosen.filter((table) => !isIn(free, table)) : [])
    setBefore({ question, chosen })
  }
  return [...lost, ...taken]
}
