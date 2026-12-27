import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { addDays, addMonths, partsOf, weeksOf } from '@/lib/calendar'
import { formatShortDate, localDate } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'

/** Where each key goes from a day. */
const KEYS: Record<string, (day: string) => string> = {
  ArrowLeft: (day) => addDays(day, -1),
  ArrowRight: (day) => addDays(day, 1),
  ArrowUp: (day) => addDays(day, -7),
  ArrowDown: (day) => addDays(day, 7),
  PageUp: (day) => addMonths(day, -1),
  PageDown: (day) => addMonths(day, 1),
}

const monthOf = (day: string) => day.slice(0, 7)

/** A button with a day, and the calendar to choose another one, up to today. */
export function DayPicker({
  day,
  today,
  onPick,
}: {
  day: string
  /** The business day. */
  today: string
  onPick: (day: string) => void
}) {
  const [open, setOpen] = useState(false)
  const label = formatShortDate(localDate(day))
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button variant="outline" aria-label={es.tickets.chooseDay(label)}>
          <CalendarIcon aria-hidden="true" />
          {label}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={8}
          aria-label={es.tickets.calendar}
          className="z-50 rounded-lg border bg-popover p-4 text-popover-foreground shadow-lg duration-200 outline-none animate-in fade-in-0 short:p-2"
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <Calendar
            day={day}
            today={today}
            onPick={(picked) => {
              setOpen(false)
              onPick(picked)
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/** One month. Its days are a single stop for Tab: the arrows move by day and by
 *  week, and PageUp and PageDown by month. A key takes the focus to the day it
 *  moves to, but the buttons of the month keep it. */
function Calendar({ day, today, onPick }: { day: string; today: string; onPick: (day: string) => void }) {
  const [reachedDay, setReachedDay] = useState(day)
  const days = useRef<HTMLTableElement>(null)
  const dayTakesFocus = useRef(true)
  const { year, month } = partsOf(reachedDay)
  const text = es.dates

  useEffect(() => {
    if (dayTakesFocus.current) days.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus()
    dayTakesFocus.current = false
  }, [reachedDay])

  function go(next: string, withFocus: boolean) {
    dayTakesFocus.current = withFocus
    setReachedDay(next < today ? next : today)
  }

  function keyDown(event: KeyboardEvent) {
    const move = KEYS[event.key]
    if (!move) return
    event.preventDefault()
    go(move(reachedDay), true)
  }

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <MonthButton label={es.tickets.monthBefore} onClick={() => go(addMonths(reachedDay, -1), false)}>
          <ChevronLeftIcon aria-hidden="true" />
        </MonthButton>
        <p aria-live="polite" className="font-bold">
          {text.monthOf(month, year)}
        </p>
        <MonthButton
          label={es.tickets.monthAfter}
          disabled={monthOf(reachedDay) >= monthOf(today)}
          onClick={() => go(addMonths(reachedDay, 1), false)}
        >
          <ChevronRightIcon aria-hidden="true" />
        </MonthButton>
      </div>
      <table ref={days} role="grid" aria-label={text.monthOf(month, year)} className="mt-1 border-separate border-spacing-1 short:border-spacing-y-0" onKeyDown={keyDown}>
        <thead>
          <tr>
            {text.weekdays.map((name) => (
              <th key={name} scope="col" abbr={name} className="size-10 text-xs font-bold tracking-wider text-muted-foreground uppercase">
                {name.slice(0, 2)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeksOf(reachedDay).map((week, i) => (
            <tr key={i}>
              {week.map((date, weekday) => (
                <td key={weekday} role="gridcell" aria-selected={date === day} className="p-0">
                  {date && (
                    <Button
                      variant="ghost"
                      size="icon"
                      tabIndex={date === reachedDay ? 0 : -1}
                      aria-label={text.fullDay(text.weekdays[weekday]!, partsOf(date).date, month)}
                      aria-current={date === today ? 'date' : undefined}
                      disabled={date > today}
                      className={cn(
                        'tabular-nums disabled:font-normal disabled:text-muted-foreground not-aria-busy:disabled:opacity-100',
                        date === today && 'border border-primary',
                        date === day && 'bg-primary text-primary-foreground hover:bg-primary-hover hover:text-primary-foreground',
                      )}
                      onClick={() => onPick(date)}
                    >
                      {partsOf(date).date}
                    </Button>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

function MonthButton({ label, ...props }: React.ComponentProps<typeof Button> & { label: string }) {
  return <Button variant="ghost" size="icon" aria-label={label} title={label} {...props} />
}
