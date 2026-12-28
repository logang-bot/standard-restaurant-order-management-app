import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { Button, READABLE_DISABLED } from '@/components/ui/button'
import { addDays } from '@/lib/calendar'
import { es } from '@/strings/es'
import { DayPicker } from './DayPicker'

/** Goes to today, a day back or forward, or to any other one. */
export function DayButtons({
  day,
  goingTo,
  today,
  last,
  label,
  onGo,
}: {
  /** The one in view. */
  day: string
  /** The one that is wanted, which may not have loaded yet. */
  goingTo: string
  today: string
  /** The last one that can be chosen. */
  last: string
  /** How it says the one in view. */
  label?: string
  onGo: (day: string) => void
}) {
  const text = es.dates
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" className={READABLE_DISABLED} disabled={goingTo === today} onClick={() => onGo(today)}>
        {text.today}
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label={text.dayBefore}
        title={text.dayBefore}
        onClick={() => onGo(addDays(goingTo, -1))}
      >
        <ChevronLeftIcon aria-hidden="true" />
      </Button>
      <DayPicker day={day} today={today} last={last} label={label} onPick={onGo} />
      <Button
        variant="outline"
        size="icon"
        aria-label={text.dayAfter}
        title={text.dayAfter}
        className={READABLE_DISABLED}
        disabled={goingTo >= last}
        onClick={() => onGo(addDays(goingTo, 1))}
      >
        <ChevronRightIcon aria-hidden="true" />
      </Button>
    </div>
  )
}
