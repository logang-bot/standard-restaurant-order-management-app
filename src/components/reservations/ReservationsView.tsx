import { ArrowLeftIcon, ClockIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { DayButtons } from '@/components/dates/DayButtons'
import { LoadFailed, ScreenHeading, useHighlight } from '@/components/manage/parts'
import { NoticeArea, type UndoNotice } from '@/components/notices/NoticeArea'
import { useSecondClick } from '@/components/notices/useSecondClick'
import { Button } from '@/components/ui/button'
import { SearchField } from '@/components/ui/search-field'
import { useToast } from '@/components/ui/toast'
import { formatDateTime, formatDay } from '@/lib/dates'
import { MAX_CUSTOMER_NAME } from '@/lib/draft'
import { isClosed, useReservationDay, useReservationSearch, type Reservation, type ReservationDay } from '@/lib/reservations'
import { es } from '@/strings/es'
import { DayContent } from './DayContent'
import { DayHours } from './DayHours'
import { ReservationForm } from './ReservationForm'
import { moreButtonOf, RESERVATION_ROW } from './ReservationTable'
import { SearchResults } from './SearchResults'
import { totalsText } from './ShiftGroup'
import type { FormTarget } from './useReservationForm'
import { STATUS_UNDO_MS, useReservationMoves, type ReservationMoves } from './useReservationMoves'

/** *Reservas*: the reservations of one business day, or what a search finds.
 *  Without a chosen day it follows the current one. */
export function ReservationsView({
  onClose,
  onOpenTables,
  onStartOrder,
}: {
  onClose: () => void
  /** Opens *Administrar* on *Mesas*. */
  onOpenTables: () => void
  /** With the name of who arrived. */
  onStartOrder: (customerName: string) => void
}) {
  const [chosenDay, setChosenDay] = useState<string>()
  const day = useReservationDay(chosenDay)
  const [query, setQuery] = useState('')
  const search = useReservationSearch(query)
  const [highlighted, highlight] = useHighlight(RESERVATION_ROW)
  const { showDone } = useToast()
  const [form, setForm] = useState<FormTarget>()
  const [hoursOf, setHoursOf] = useState<ReservationDay>()
  /** The one that was saved, until it is in view as it was saved. */
  const [sought, setSought] = useState<Reservation>()
  const moves = useReservationMoves(() => Promise.all([day.reload(), search.reload()]))
  useSecondClick()

  const text = es.reservations
  const isSearching = query.trim() !== ''

  function saved(reservation: Reservation, isNew: boolean) {
    const { businessDay, customerName } = reservation
    setForm(undefined)
    showDone(isNew ? text.form.taken(customerName) : text.form.saved(customerName))
    setSought(reservation)
    void day.reload()
    void search.reload()
    if (!isNew && isSearching) return
    setQuery('')
    setChosenDay(businessDay === day.data?.today ? undefined : businessDay)
  }

  const { data } = day
  const shown = day.failed ? undefined : data
  const inView = isSearching ? search.data?.reservations : shown?.reservations
  if (sought && inView?.some(({ id, version }) => id === sought.id && version >= sought.version)) {
    setSought(undefined)
    highlight(sought.id)
  }
  const options = {
    highlighted,
    actions: {
      isBusy: moves.isBusy,
      onMove: moves.move,
      onChange: (reservation: Reservation) => setForm({ reservation }),
      onStartOrder: ({ customerName }: Reservation) => onStartOrder(customerName),
    },
  }

  return (
    <main className="relative flex min-h-0 flex-1 flex-col">
      {/* `relative` holds what is only for screen readers, which would otherwise
          make the page taller than the window. */}
      <div className="relative min-h-0 flex-1 overflow-y-auto px-8 pt-6 pb-28 short:px-4 short:pt-4">
        <div className="mx-auto max-w-6xl space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="ghost" className="mr-auto -ml-3" onClick={onClose}>
              <ArrowLeftIcon aria-hidden="true" />
              {es.manage.backToOrders}
            </Button>
            <SearchField
              label={text.find}
              leaveLabel={text.leaveSearch}
              maxLength={MAX_CUSTOMER_NAME}
              className="w-80"
              value={query}
              onChange={setQuery}
            />
            {shown && canReserve(shown) && (
              <Button onClick={() => setForm({ day: shown.businessDay < shown.today ? shown.today : shown.businessDay })}>
                <PlusIcon aria-hidden="true" />
                {text.new}
              </Button>
            )}
          </div>
          {isSearching ? (
            <>
              <ScreenHeading title={text.results} count={search.data && text.count(search.data.reservations.length)} />
              <SearchResults search={search} today={data?.today ?? ''} {...options} />
            </>
          ) : (
            <>
              <ScreenHeading title={text.title} count={shown && headingOf(shown)}>
                {data && (
                  <div className="flex flex-wrap items-center gap-2">
                    <DayButtons
                      day={shown?.businessDay ?? chosenDay ?? data.today}
                      goingTo={chosenDay ?? data.today}
                      today={data.today}
                      last={data.lastDay}
                      label={formatDay(shown?.businessDay ?? chosenDay ?? data.today)}
                      onGo={(next) => setChosenDay(next === data.today ? undefined : next)}
                    />
                    {shown && shown.businessDay >= shown.today && (
                      <Button variant="outline" className="ml-2" onClick={() => setHoursOf(shown)}>
                        <ClockIcon aria-hidden="true" />
                        {text.hours.change}
                      </Button>
                    )}
                  </div>
                )}
              </ScreenHeading>
              {day.failed && <LoadFailed text={text.dayFailed} onRetry={day.retry} />}
              {shown?.ownHours && (
                <p className="flex items-center gap-2 font-semibold">
                  <ClockIcon aria-hidden="true" className="size-5 shrink-0" />
                  {text.hours.own(shown.ownHours.changedBy.name, formatDateTime(new Date(shown.ownHours.changedAt)))}
                </p>
              )}
              {shown && <DayContent day={shown} onOpenTables={onOpenTables} {...options} />}
            </>
          )}
        </div>
      </div>
      <div className="relative">
        <NoticeArea notices={noticesOf(moves, inView)} />
      </div>
      {form && (
        <ReservationForm
          target={form}
          returnFocus={'reservation' in form ? () => moreButtonOf(form.reservation) : undefined}
          onClose={() => setForm(undefined)}
          onSaved={saved}
        />
      )}
      {hoursOf && (
        <DayHours
          day={data?.businessDay === hoursOf.businessDay ? data : hoursOf}
          reload={day.reload}
          onClose={() => setHoursOf(undefined)}
        />
      )}
    </main>
  )
}

/** The day of the answer, so it is always the one of the rows. */
function headingOf({ businessDay, today, reservations }: ReservationDay): string {
  const day = formatDay(businessDay)
  const name = businessDay === today ? es.reservations.todayIs(day) : day
  return reservations.length > 0 ? `${name} · ${totalsText(reservations)}` : name
}

/** A past day with reservations offers one for today. */
const canReserve = ({ businessDay, today, tables, hours, reservations }: ReservationDay) =>
  tables.length > 0 && !isClosed(hours) && (businessDay >= today || reservations.length > 0)

/** The undo of the last change of status, until the reservation changes again. */
function noticesOf({ last, isBusy, undo }: ReservationMoves, inView: Reservation[] | undefined): UndoNotice[] {
  if (!last) return []
  const { reservation } = last.value
  const now = inView?.find(({ id }) => id === reservation.id) ?? reservation
  const isBusyNow = isBusy(reservation)
  if (!isBusyNow && (now.status !== reservation.status || now.version !== reservation.version)) return []
  const text = es.reservations.moves
  return [{
    id: `${reservation.id}-${reservation.status}`,
    duration: STATUS_UNDO_MS,
    until: last.until,
    text: text.moved(reservation.customerName, reservation.status),
    action: text.undo,
    disabled: isBusyNow,
    onAction: undo,
  }]
}
