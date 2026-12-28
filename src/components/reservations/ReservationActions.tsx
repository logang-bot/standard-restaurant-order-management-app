import { BanIcon, ClipboardListIcon, PencilIcon, UserCheckIcon, UserXIcon } from 'lucide-react'
import { ActionsMenu, type MenuAction } from '@/components/ui/actions-menu'
import { Button } from '@/components/ui/button'
import type { Reservation, ReservationStatus } from '@/lib/reservations'
import { es } from '@/strings/es'

export interface RowActions {
  isBusy: (reservation: Reservation) => boolean
  onMove: (reservation: Reservation, to: ReservationStatus) => void
  onChange: (reservation: Reservation) => void
  onStartOrder: (reservation: Reservation) => void
}

/** What can be done with a reservation. The backend decides
 *  (backend/src/reservations/status.rs). */
function optionsOf({ status, businessDay }: Reservation, today: string) {
  const [isToday, hasStarted] = [businessDay === today, businessDay <= today]
  const isBooked = status === 'booked'
  return {
    canArrive: isBooked ? hasStarted : status === 'no_show' && isToday,
    canOrder: status === 'arrived' && isToday,
    canChange: isBooked && businessDay >= today,
    canMiss: isBooked && hasStarted,
    canCancel: isBooked,
  }
}

/** Its next step and its **⋯**. *Empezar pedido* is another button than *Llegó*,
 *  so the second click of a double click doesn't reach it. */
export function ReservationActions({
  reservation,
  today,
  actions,
}: {
  reservation: Reservation
  /** The business day. */
  today: string
  actions: RowActions
}) {
  const text = es.reservations
  const can = optionsOf(reservation, today)
  const busy = actions.isBusy(reservation)
  const labelOf = (action: string) => text.actionOf(action, reservation.customerName)
  const more: (MenuAction | false)[] = [
    can.canChange && { icon: <PencilIcon />, text: text.change, onSelect: () => actions.onChange(reservation) },
    can.canMiss && { icon: <UserXIcon />, text: text.noShow, onSelect: () => actions.onMove(reservation, 'no_show') },
    can.canCancel && { icon: <BanIcon />, text: text.cancel, danger: true, onSelect: () => actions.onMove(reservation, 'cancelled') },
  ]
  return (
    <div className="flex flex-wrap justify-end gap-2">
      {can.canArrive && (
        <Button
          key="arrive"
          variant="outline"
          aria-label={labelOf(text.arrive)}
          aria-busy={busy}
          onClick={() => actions.onMove(reservation, 'arrived')}
        >
          <UserCheckIcon aria-hidden="true" />
          {text.arrive}
        </Button>
      )}
      {can.canOrder && (
        <Button key="order" variant="outline" aria-label={labelOf(text.startOrder)} onClick={() => actions.onStartOrder(reservation)}>
          <ClipboardListIcon aria-hidden="true" />
          {text.startOrder}
        </Button>
      )}
      {can.canCancel && (
        <ActionsMenu
          label={labelOf(text.moreActions)}
          title={text.moreActions}
          disabled={busy}
          actions={more.filter((action) => action !== false)}
        />
      )}
    </div>
  )
}
