import { Button } from '@/components/ui/button'
import { useReservationDay } from '@/lib/reservations'
import { es } from '@/strings/es'

/** Opens *Reservas*, and says how many of today are still to come. */
export function ReservationsButton({ isOpen, onOpen }: { isOpen: boolean; onOpen: () => void }) {
  const { data, failed } = useReservationDay()
  const expected = failed ? 0 : (data?.reservations.filter(({ status }) => status === 'booked').length ?? 0)
  const text = es.reservations
  return (
    <Button
      variant="outline"
      aria-current={isOpen ? 'page' : undefined}
      aria-label={expected > 0 ? text.expected(expected) : undefined}
      className="has-data-expected:pr-2 aria-[current=page]:border-primary aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
      onClick={onOpen}
    >
      {text.title}
      {expected > 0 && (
        <span
          data-expected
          className="flex h-6 min-w-6 items-center justify-center rounded-full bg-status-new-bg px-1.5 text-sm font-bold text-status-new-text tabular-nums"
        >
          {expected}
        </span>
      )}
    </Button>
  )
}
