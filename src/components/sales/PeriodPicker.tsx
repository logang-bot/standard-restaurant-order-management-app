import { useEffect, useRef } from 'react'
import { DayPicker } from '@/components/dates/DayPicker'
import { RadioPills } from '@/components/ui/form'
import { formatShortDate, localDate } from '@/lib/dates'
import { NAMED, type Choice, type Days } from '@/lib/sales'
import { es } from '@/strings/es'

const text = es.sales

/** Which days: a period by its name, or a first and a last one. */
export function PeriodPicker({
  choice,
  shown,
  takesFocus,
  onChoose,
}: {
  choice: Choice
  /** The days in view, and the current one. `undefined` until they load. */
  shown: (Days & { today: string }) | undefined
  /** When it appears after the PIN pad, whose button is gone. */
  takesFocus: boolean
  onChoose: (choice: Choice) => void
}) {
  const pills = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (takesFocus) pills.current?.querySelector<HTMLElement>('input:checked')?.focus()
  }, [takesFocus])
  const range = typeof choice === 'string' ? undefined : choice
  return (
    <div className="space-y-3">
      <div ref={pills}>
        <RadioPills
          legend={text.periods}
          legendIsHidden
          options={[
            ...NAMED.map((value) => ({ value, label: text.period[value] })),
            { value: 'range' as const, label: text.period.range, disabled: !shown },
          ]}
          value={range ? 'range' : (choice as (typeof NAMED)[number])}
          onChange={(value) => onChoose(value === 'range' ? { from: shown!.from, to: shown!.to } : value)}
        />
      </div>
      {range && shown && <RangeFields range={range} today={shown.today} onChoose={onChoose} />}
    </div>
  )
}

/** Its two ends never cross: the other one follows the one that is picked. */
function RangeFields({ range: { from, to }, today, onChoose }: { range: Days; today: string; onChoose: (days: Days) => void }) {
  const ends = [
    { title: text.from, day: from, pick: (day: string) => onChoose({ from: day, to: day > to ? day : to }) },
    { title: text.to, day: to, pick: (day: string) => onChoose({ from: day < from ? day : from, to: day }) },
  ]
  return (
    <div className="flex flex-wrap gap-x-6 gap-y-3">
      {ends.map(({ title, day, pick }) => (
        <div key={title} className="flex items-center gap-2">
          <span className="font-medium">{title}</span>
          <DayPicker
            day={day}
            today={today}
            last={today}
            aria-label={text.endOf(title, formatShortDate(localDate(day)))}
            onPick={pick}
          />
        </div>
      ))}
    </div>
  )
}
