import { useRef, useState } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { useHere } from '@/components/notices/useHere'
import { useOffer } from '@/components/notices/useOffer'
import { useToast } from '@/components/ui/toast'
import { ApiError, errorText } from '@/lib/api'
import {
  RESERVATIONS, STATUS_UNDO_LIMIT_MS, type Reservation, type ReservationStatus, type ReservedTable,
} from '@/lib/reservations'
import { es } from '@/strings/es'

/** How long the undo of a status is offered. */
export const STATUS_UNDO_MS = 5000

/** The refusals that asking again doesn't change. */
const FINAL = [
  'reservation_undo_expired', 'reservation_status_changed', 'reservation_table_unavailable', 'reservation_not_found',
]

const codeOf = (err: unknown) => (err instanceof ApiError ? err.code : 'unknown')

/** The names of the tables that a refusal says can't be had. */
const tablesOf = (err: unknown) =>
  ((err as ApiError).data as { tables: ReservedTable[] }).tables.map(({ name }) => name).join(', ')

/** A reservation as a change of status left it, and when that was. */
interface Moved {
  reservation: Reservation
  at: number
}

/** What to say when a request fails, for the two things that depend on it. */
interface Failure {
  /** No answer came. It could have been saved in spite of that. */
  unreachable: string
  noTable: (tables: string) => string
}

export interface ReservationMoves {
  /** A request about it is on its way, or the day hasn't loaded again since. */
  isBusy: (reservation: Reservation) => boolean
  move: (reservation: Reservation, to: ReservationStatus) => void
  /** The last change of status, while its undo is offered. */
  last: { value: Moved; until: number } | undefined
  undo: () => void
}

/** Says what happened to a reservation, one request at a time for each, and
 *  undoes the last one. `reload` ends when what is on screen has the change: a
 *  row changes with it, not before. */
export function useReservationMoves(reload: () => Promise<unknown>): ReservationMoves {
  const { api } = useConnection()
  const { showDone, showError, clear } = useToast()
  const here = useHere()
  const [last, setLast] = useOffer<Moved>()
  const [busy, setBusy] = useState<ReadonlySet<number>>(new Set())
  /** State is too late to stop a second click. */
  const underWay = useRef(new Set<number>())
  const text = es.reservations.moves

  async function run({ id, customerName }: Reservation, failure: Failure, request: () => Promise<void>) {
    if (underWay.current.has(id)) return
    underWay.current.add(id)
    setBusy(new Set(underWay.current))
    clear()
    try {
      await request()
    } catch (err) {
      sayWhy(err, customerName, failure)
    } finally {
      await reload()
      underWay.current.delete(id)
      setBusy(new Set(underWay.current))
    }
  }

  /** Without a current user the app is asking who is working. */
  function sayWhy(err: unknown, name: string, { unreachable, noTable }: Failure) {
    const code = codeOf(err)
    if (code === 'session_required') return
    if (code === 'network') return showError(unreachable)
    if (code === 'reservation_status_changed') return showError(text.changed(name))
    showError(code === 'reservation_table_unavailable' ? noTable(tablesOf(err)) : errorText(err))
  }

  const post = (id: number, action: string, body: unknown) =>
    api.send<Reservation>('POST', `${RESERVATIONS}/${id}/${action}`, body)

  function move(reservation: Reservation, to: ReservationStatus) {
    const { id, customerName } = reservation
    const failure = { unreachable: text.notMoved(customerName, to), noTable: text.noTable }
    void run(reservation, failure, async () => {
      const moved = await post(id, 'status', { to })
      const at = Date.now()
      if (here.current) setLast({ value: { reservation: moved, at }, until: at + STATUS_UNDO_MS })
      else showDone(text.moved(customerName, to))
    })
  }

  /** Offers it again for a while if it could still work, unless there is a newer
   *  one by now. */
  function offerAgain(value: Moved, err?: unknown) {
    const until = Math.min(Date.now() + STATUS_UNDO_MS, value.at + STATUS_UNDO_LIMIT_MS)
    const isOver = !err || FINAL.includes(codeOf(err)) || until <= Date.now()
    setLast((current) => (current && current.value !== value ? current : isOver ? undefined : { value, until }))
  }

  function undo() {
    if (!last) return
    const { value } = last
    const { id, customerName, status } = value.reservation
    const failure = { unreachable: text.notUndone(customerName), noTable: text.noUndo }
    void run(value.reservation, failure, async () => {
      try {
        await post(id, 'status/undo', { from: status })
        offerAgain(value)
      } catch (err) {
        offerAgain(value, err)
        throw err
      }
    })
  }

  return { isBusy: ({ id }) => busy.has(id), move, last, undo }
}
