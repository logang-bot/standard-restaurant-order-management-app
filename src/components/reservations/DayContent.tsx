import { PlusIcon } from 'lucide-react'
import { EmptyState } from '@/components/manage/parts'
import { Button } from '@/components/ui/button'
import { SHIFTS, isClosed, type ReservationDay } from '@/lib/reservations'
import { es } from '@/strings/es'
import type { RowOptions } from './ReservationTable'
import { ShiftGroup } from './ShiftGroup'

/** "Almuerzo de 11:00 a 16:00 · Cena de 18:00 a 23:00". */
const hoursText = ({ hours }: ReservationDay) =>
  SHIFTS.filter((shift) => hours[shift].open)
    .map((shift) => es.reservations.shiftSpan(shift, hours[shift].starts, hours[shift].ends))
    .join(' · ')

/** The reservations of a day, or why there are none. */
export function DayContent({
  day,
  onOpenTables,
  ...options
}: { day: ReservationDay; onOpenTables: () => void } & Omit<RowOptions, 'today'>) {
  const text = es.reservations
  if (day.reservations.length > 0) {
    return SHIFTS.map((shift) => <ShiftGroup key={shift} shift={shift} day={day} {...options} />)
  }
  if (day.tables.length === 0) {
    return (
      <EmptyState title={text.noTables} hint={text.noTablesHint}>
        <Button onClick={onOpenTables}>
          <PlusIcon aria-hidden="true" />
          {text.addTables}
        </Button>
      </EmptyState>
    )
  }
  if (isClosed(day.hours)) return <EmptyState title={text.closed} hint={text.closedHint} />
  return <EmptyState title={day.businessDay === day.today ? text.noneToday : text.none} hint={hoursText(day)} />
}
