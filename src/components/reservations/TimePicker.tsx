import { ClockIcon } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { PICKED, PickerPopover } from '@/components/dates/PickerPopover'
import { Button } from '@/components/ui/button'
import { timesIn } from '@/lib/reservationHours'
import { SHIFTS, type ReservationDay, type Shift } from '@/lib/reservations'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'

/** How many times away each key goes. Two of them are an hour. */
const KEYS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 }

type DayHours = Pick<ReservationDay, 'hours' | 'dayStart'>

interface ShiftTimes {
  shift: Shift
  times: string[]
}

const shiftTimesOf = ({ hours, dayStart }: DayHours): ShiftTimes[] =>
  SHIFTS.map((shift) => ({ shift, times: timesIn(hours[shift], dayStart) })).filter(({ times }) => times.length > 0)

/** A button with a clock, and the times when a day takes reservations to choose
 *  one. */
export function TimePicker({
  day,
  time,
  className,
  onPick,
}: {
  /** `undefined` until it has loaded. */
  day: DayHours | undefined
  /** The one that is chosen, which may not be in the list. */
  time: string | undefined
  className?: string
  onPick: (time: string) => void
}) {
  const [open, setOpen] = useState(false)
  const text = es.reservations.form
  const shifts = day ? shiftTimesOf(day) : []
  const isEmpty = shifts.length === 0
  if (open && isEmpty) setOpen(false)
  return (
    <PickerPopover
      open={open}
      trigger={
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={text.chooseTime}
          title={text.chooseTime}
          disabled={isEmpty}
          className={className}
        >
          <ClockIcon aria-hidden="true" />
        </Button>
      }
      label={text.timeList}
      side="right"
      className="max-h-(--radix-popover-content-available-height) overflow-y-auto"
      onOpenChange={setOpen}
    >
      <TimeList
        shifts={shifts}
        time={time}
        onPick={(picked) => {
          setOpen(false)
          onPick(picked)
        }}
      />
    </PickerPopover>
  )
}

/** Lunch and dinner side by side, with an hour and its half in each row. All of it
 *  is a single stop for Tab, and the arrows go on from one shift to the other. */
function TimeList({ shifts, time, onPick }: { shifts: ShiftTimes[]; time: string | undefined; onPick: (time: string) => void }) {
  const [focused, setFocused] = useState(time)
  const all = shifts.flatMap(({ times }) => times)
  const reached = all.find((one) => one === focused) ?? all[0]
  return (
    <div className="flex gap-6 short:gap-4" onKeyDown={moveFocus}>
      {shifts.map(({ shift, times }) => (
        <div key={shift} role="group" aria-label={es.reservations.shifts[shift]}>
          <p aria-hidden="true" className="mb-2 text-center text-xs font-medium tracking-wider text-muted-foreground uppercase short:mb-1">
            {es.reservations.shifts[shift]}
          </p>
          <div className="grid grid-cols-2 gap-1 short:gap-y-0">
            {times.map((one) => (
              <Button
                key={one}
                type="button"
                variant="ghost"
                tabIndex={one === reached ? 0 : -1}
                aria-pressed={one === time}
                className={cn('w-16 px-0 tabular-nums', one.endsWith(':30') ? 'col-start-2' : 'col-start-1', one === time && PICKED)}
                onFocus={() => setFocused(one)}
                onClick={() => onPick(one)}
              >
                {one}
              </Button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function moveFocus(event: KeyboardEvent<HTMLElement>) {
  const move = KEYS[event.key]
  if (!move) return
  event.preventDefault()
  const times = [...event.currentTarget.querySelectorAll('button')]
  const next = times.findIndex((time) => time === document.activeElement) + move
  times[Math.min(Math.max(next, 0), times.length - 1)]?.focus()
}
