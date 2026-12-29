import { HandPlatterIcon, MessageSquareTextIcon, MinusIcon, PlusIcon } from 'lucide-react'
import { useEffect, useRef, type ComponentProps, type ReactNode, type RefObject } from 'react'
import type { BarLine } from '@/lib/draft'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { LINE_BUTTON } from './lineButton'
import { useDraft } from './DraftProvider'
import { NotePopover } from './NotePopover'

/** Two rows of lines, or one where there is little space. The height is always the
 *  same: if the bar grew with the order, the tiles would move away from under the
 *  finger. At the side they take what is left. */
const HEIGHT = 'h-28 @max-[44rem]:h-13 short:h-11 xl:h-auto xl:min-h-0 xl:flex-1'

/** The lines of the order. More than fit scroll. */
export function BarLines({
  ref: list,
  lines,
  readOnly,
  blocked,
  onScroll,
}: {
  ref: RefObject<HTMLUListElement | null>
  lines: BarLine[]
  /** They can't be saved any more, only read. */
  readOnly: boolean
  /** The dish that keeps the order from being saved. */
  blocked: number | undefined
  onScroll: ComponentProps<'ul'>['onScroll']
}) {
  useLineInView(list, lines.length, blocked)
  if (lines.length === 0) return <HowToBegin />
  return (
    <div className={cn(HEIGHT, 'relative')}>
      {/* The padding keeps the focus outline from being cut. */}
      <ul
        ref={list}
        className="absolute -inset-1.5 flex scroll-p-1.5 flex-wrap content-start gap-2 overflow-y-auto p-1.5 xl:flex-nowrap xl:flex-col xl:gap-0"
        onScroll={onScroll}
      >
        {lines.map((line) => (
          <Line key={line.itemId} line={line} readOnly={readOnly} blocked={line.itemId === blocked} />
        ))}
      </ul>
    </div>
  )
}

/** Brings into view a new dish, which goes last, and the one that keeps the order
 *  from being saved, which can be anywhere. */
function useLineInView(list: RefObject<HTMLUListElement | null>, count: number, blocked: number | undefined) {
  const before = useRef(count)
  useEffect(() => {
    if (count > before.current) list.current?.lastElementChild?.scrollIntoView({ block: 'nearest' })
    before.current = count
  }, [count, list])
  useEffect(() => {
    if (blocked) list.current?.querySelector('[data-blocked]')?.scrollIntoView({ block: 'nearest' })
  }, [blocked, list])
}

function HowToBegin() {
  return (
    <div className={cn(HEIGHT, 'flex items-center gap-3 text-muted-foreground xl:flex-col xl:pt-8 xl:text-center')}>
      <HandPlatterIcon aria-hidden="true" className="size-6 shrink-0 @max-[44rem]:max-xl:hidden" />
      <p className="min-w-0 text-pretty">{es.orders.bar.empty}</p>
    </div>
  )
}

/** Below the menu each line is a pill. At the side it is a row, with its name
 *  before its buttons. */
function Line({ line, readOnly, blocked }: { line: BarLine; readOnly: boolean; blocked: boolean }) {
  const { dispatch } = useDraft()
  const text = es.orders.bar
  const { itemId, name, problem } = line
  return (
    <li
      data-blocked={blocked || undefined}
      className={cn(
        'flex min-h-13 max-w-full items-center gap-1 rounded-full border bg-bar-line px-2 duration-200 animate-in fade-in-50 zoom-in-95 short:min-h-11',
        'xl:gap-1.5 xl:rounded-none xl:border-0 xl:border-b xl:bg-transparent xl:px-0 xl:py-2',
        problem && 'border-destructive',
      )}
    >
      {!readOnly && (
        <LineButton label={text.removeOne(name)} onClick={() => dispatch({ type: 'remove', itemId })}>
          <MinusIcon aria-hidden="true" className="size-4" />
        </LineButton>
      )}
      <span aria-hidden="true" className="min-w-6 shrink-0 text-center tabular-nums">
        {line.quantity}
      </span>
      {!readOnly && (
        <LineButton label={text.addOne(name)} disabled={!line.canAdd} onClick={() => dispatch({ type: 'add', itemId })}>
          <PlusIcon aria-hidden="true" className="size-4" />
        </LineButton>
      )}
      <LineText line={line} readOnly={readOnly} />
      {!readOnly && <NotePopover line={line} onNote={(note) => dispatch({ type: 'note', itemId, note })} />}
    </li>
  )
}

/** The dish, with its note and why it can't be sold below. */
function LineText({ line: { quantity, name, note, problem }, readOnly }: { line: BarLine; readOnly: boolean }) {
  return (
    <div className="min-w-0 px-1.5 leading-tight xl:order-first xl:flex-1 xl:pl-0">
      <p data-line className={cn('truncate xl:wrap-anywhere xl:whitespace-normal', readOnly && 'text-muted-foreground')}>
        <span className="sr-only">{es.orders.today.quantity(quantity)}</span> {name}
      </p>
      {note && (
        <p className="flex items-center gap-1 text-note text-accent-foreground">
          <MessageSquareTextIcon aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="truncate xl:wrap-anywhere xl:whitespace-normal">{note}</span>
        </p>
      )}
      {problem && (
        <p className="text-note text-destructive-text">{problem === 'soldOut' ? es.orders.soldOut : es.orders.bar.hidden}</p>
      )}
    </div>
  )
}

function LineButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      className={cn(
        LINE_BUTTON,
        'bg-bar-button text-card-foreground hover:bg-bar-button-hover disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-bar-button xl:bg-bar-line',
      )}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
