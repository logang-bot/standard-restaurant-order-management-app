import { CalendarDaysIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useReservationDay } from '@/lib/reservations'
import { cn } from '@/lib/utils'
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
      className={cn('text-note tracking-[0.14em] uppercase has-data-expected:pr-2', isOpen && 'border-gold-edge bg-choice')}
      onClick={onOpen}
    >
      <CalendarDaysIcon aria-hidden="true" className="size-4.5" />
      {text.title}
      {expected > 0 && (
        <span
          data-expected
          className="flex h-6 min-w-6 items-center justify-center rounded-full border border-gold-edge bg-gold px-1.5 text-sm font-medium tracking-normal text-gold-foreground tabular-nums"
        >
          {expected}
        </span>
      )}
    </Button>
  )
}
