import { useRef, useState, type KeyboardEvent } from 'react'
import { CELL, HEAD } from '@/components/manage/table'
import { Button } from '@/components/ui/button'
import { formatMoney } from '@/lib/money'
import { barText, formatCount, type ChartBar } from '@/lib/salesText'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { INNER_TABLE, NUMBER, SalesCard } from './parts'

const text = es.sales

/** Where each key goes from the chosen bar, of `count`. */
const KEYS: Record<string, (at: number, count: number) => number> = {
  ArrowLeft: (at) => Math.max(0, at - 1),
  ArrowRight: (at, count) => Math.min(count - 1, at + 1),
  Home: () => 0,
  End: (_, count) => count - 1,
}

/** The width of a bar and of its label: an equal part, but never so wide that a few
 *  bars are lost in it. */
const COLUMN = 'min-w-0 max-w-36 flex-1'

/** Bars that go in time, or the same as a table. */
export function ColumnChart({ title, unit, period, bars }: {
  title: string
  /** What each bar is: *Día*. */
  unit: string
  /** With other days, the chosen bar is the highest one again. */
  period: string
  bars: ChartBar[]
}) {
  const [isTable, setIsTable] = useState(false)
  const view = isTable ? text.asChart : text.asTable
  return (
    <SalesCard
      title={title}
      aside={
        <Button variant="ghost" className="-mr-3" aria-label={text.viewOf(view, title)} onClick={() => setIsTable(!isTable)}>
          {view}
        </Button>
      }
    >
      {isTable ? <BarsAsTable title={title} unit={unit} bars={bars} /> : <Columns title={title} period={period} bars={bars} />}
    </SalesCard>
  )
}

/** The bars are one stop for Tab, and the arrows move between them. The line below
 *  says what the chosen one has: nothing floats over the others. */
function Columns({ title, period, bars }: { title: string; period: string; bars: ChartBar[] }) {
  const [picked, setPicked] = useState<{ period: string; key: string }>()
  const group = useRef<HTMLDivElement>(null)
  const highest = Math.max(...bars.map((bar) => bar.amount.totalCentavos))
  const pickedAt = picked?.period === period ? bars.findIndex((bar) => bar.key === picked.key) : -1
  const at = pickedAt >= 0 ? pickedAt : bars.findIndex((bar) => bar.amount.totalCentavos === highest)
  const chosen = bars[at]!
  const pick = (bar: ChartBar) => setPicked({ period, key: bar.key })
  const focusToPick = (to: number) => group.current!.querySelectorAll('button')[to]!.focus()

  function keyDown(event: KeyboardEvent) {
    const move = KEYS[event.key]
    if (!move) return
    event.preventDefault()
    focusToPick(move(at, bars.length))
  }

  return (
    <div>
      <div aria-hidden="true" className="flex items-center gap-2 text-xs text-muted-foreground">
        <span data-highest className="tabular-nums">{formatMoney(highest)}</span>
        <span className="h-px flex-1 bg-border" />
      </div>
      <div ref={group} role="group" aria-label={title} className="flex h-44 items-end justify-center border-b border-input" onKeyDown={keyDown}>
        {bars.map((bar) => (
          <Column key={bar.key} bar={bar} share={bar.amount.totalCentavos / highest} isChosen={bar === chosen} onPick={() => pick(bar)} />
        ))}
      </div>
      <div aria-hidden="true" className="mt-1 flex min-h-5 justify-center text-xs text-muted-foreground">
        {bars.map((bar) => (
          <span
            key={bar.key}
            data-label
            className={cn(COLUMN, 'flex justify-center text-center whitespace-pre', bar === chosen && 'text-foreground')}
          >
            {bar.label}
          </span>
        ))}
      </div>
      <p data-chosen className="mt-3 min-h-6 text-center">
        <span className="font-medium">{chosen.name}</span>
        {barText(chosen).slice(chosen.name.length)}
      </p>
    </div>
  )
}

/** As tall as the chart, so a low bar is as easy to point at as a high one. */
function Column({ bar, share, isChosen, onPick }: { bar: ChartBar; share: number; isChosen: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      aria-label={barText(bar)}
      aria-current={isChosen}
      tabIndex={isChosen ? 0 : -1}
      className={cn(
        COLUMN,
        'flex h-full items-end justify-center rounded-t-sm px-px focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
        isChosen && 'bg-muted',
      )}
      onPointerEnter={onPick}
      onFocus={onPick}
      onClick={onPick}
    >
      <span
        data-bar
        style={{ height: `${share * 100}%` }}
        className={cn('w-full max-w-6 rounded-t-sm transition-[height] duration-300 ease-out', isChosen ? 'bg-primary' : 'bg-gold-edge')}
      />
    </button>
  )
}

function BarsAsTable({ title, unit, bars }: { title: string; unit: string; bars: ChartBar[] }) {
  return (
    <table className={cn(INNER_TABLE, 'max-w-160')} aria-label={title}>
      <thead>
        <tr>
          <th className={cn(HEAD, 'w-full')}>{unit}</th>
          <th className={cn(HEAD, NUMBER)}>{text.orders}</th>
          <th className={cn(HEAD, NUMBER)}>{text.sold}</th>
        </tr>
      </thead>
      <tbody>
        {bars.map((bar) => (
          <tr key={bar.key}>
            <td className={CELL}>{bar.name}</td>
            <td className={cn(CELL, NUMBER)}>{formatCount(bar.amount.orders)}</td>
            <td className={cn(CELL, NUMBER)}>{formatMoney(bar.amount.totalCentavos)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
