import { HandPlatterIcon, LoaderCircleIcon, MessageSquareTextIcon, MinusIcon, PlusIcon } from 'lucide-react'
import { useEffect, useId, useRef, type ComponentProps, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { PILL, PILL_ON } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { MAX_CUSTOMER_NAME, countOf, isEmpty, totalOf, type BarLine, type Draft } from '@/lib/draft'
import { formatMoney } from '@/lib/money'
import type { Service } from '@/lib/orders'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { useDraft } from './DraftProvider'
import { NotePopover } from './NotePopover'
import { useOutOfView } from './useOutOfView'

/** Above the three columns, or the rows of a narrow window. */
const LABEL = 'flex min-h-8 items-center gap-x-3 font-semibold @min-[44rem]:min-h-10'

const LINES_HEIGHT = 'h-28 @max-[44rem]:h-13 short:h-11'

/** Whether it is the second click of a double click. The first one can have put
 *  another order in the bar, or a reason to look at it again. */
const isSecond = (event: MouseEvent) => event.detail > 1

/** The order being made or edited, and everything that will be saved. */
export function OrderBar({
  nameField,
  nameMissing,
  onSubmit,
  onClear,
  onDiscard,
}: {
  nameField: RefObject<HTMLInputElement | null>
  /** Someone tried to save it without a name. */
  nameMissing: boolean
  onSubmit: () => void
  onClear: () => void
  onDiscard: () => void
}) {
  const { draft, lines, conflict, waiting, saving, undoing, dispatch } = useDraft()
  const { editing } = draft
  const id = useId()
  const text = es.orders.bar
  const count = countOf(lines)
  const { list, above, below, onScroll } = useOutOfView()
  const blocked = conflict ? undefined : lines.find((line) => line.problem)
  // An undo is about to put another order in the bar.
  const canSave = lines.length > 0 && !lines.some((line) => line.problem) && !conflict && !undoing

  return (
    <form
      aria-label={editing ? text.editing(editing.number) : text.title}
      noValidate
      // Nothing may change while it is being saved.
      inert={saving}
      className="@container relative shrink-0 rounded-lg border border-bar-border bg-bar p-4 text-card-foreground shadow-md short:p-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (canSave) onSubmit()
      }}
    >
      {(editing || waiting > 0) && (
        <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          {editing && (
            <p className="rounded-sm bg-accent px-2 py-0.5 font-bold text-accent-foreground">
              {text.editing(editing.number)}
            </p>
          )}
          {waiting > 0 && <p className="text-muted-foreground">{text.waiting(waiting)}</p>}
        </div>
      )}
      <div className="order-bar">
        <div
          inert={!!conflict}
          className={cn('flex flex-col gap-1 [grid-area:name] @min-[44rem]:gap-2', conflict && 'text-muted-foreground')}
        >
          <label htmlFor={`${id}-customer`} className={cn(LABEL, 'sr-only @min-[44rem]:not-sr-only')}>
            {text.customer}
          </label>
          <Input
            ref={nameField}
            id={`${id}-customer`}
            className={cn(
              'h-13 bg-background text-lg font-semibold text-ellipsis short:h-11 @max-[44rem]:px-2.5 @max-[44rem]:text-base',
              nameMissing && 'placeholder:text-destructive-text',
              conflict && 'text-muted-foreground',
            )}
            maxLength={MAX_CUSTOMER_NAME}
            autoComplete="off"
            spellCheck={false}
            placeholder={nameMissing ? text.customerMissing : text.customerPlaceholder}
            aria-invalid={nameMissing}
            aria-describedby={nameMissing ? `${id}-missing` : undefined}
            value={draft.customerName}
            onChange={(event) => dispatch({ type: 'name', customerName: event.target.value })}
          />
          {nameMissing && (
            <span id={`${id}-missing`} role="alert" className="sr-only">
              {text.customerMissing}
            </span>
          )}
        </div>

        <ServiceChoice
          service={draft.service}
          disabled={!!conflict}
          onChange={(service) => dispatch({ type: 'service', service })}
        />

        <div className="flex min-w-0 flex-col gap-1 [grid-area:lines] @min-[44rem]:gap-2">
          {/* One row whatever it says, or the bar would grow. */}
          <div className={LABEL}>
            {/* A narrow bar has room for one of the two. */}
            <span className={cn(blocked && '@max-[44rem]:sr-only')}>{text.lines}</span>
            {count > 0 && !blocked && (
              <span className="min-w-0 truncate text-muted-foreground">
                {[
                  text.count(count),
                  [above > 0 && text.above(above), below > 0 && text.below(below)].filter(Boolean).join(', '),
                ].filter(Boolean).join(' · ')}
              </span>
            )}
            {/* Always in the page, so screen readers announce it when it appears. */}
            <span role="status" title={blocked && whatToDo(blocked, !!editing)} className="min-w-0 truncate text-destructive-text">
              {blocked && whatToDo(blocked, !!editing)}
            </span>
            {editing ? (
              <Button
                type="button"
                variant="outline"
                className="-my-1 ml-auto"
                onClick={(event) => !isSecond(event) && onDiscard()}
              >
                {text.discard}
              </Button>
            ) : (
              !isEmpty(draft) && (
                <Button
                  type="button"
                  variant="ghost"
                  className="-my-1 ml-auto text-muted-foreground"
                  onClick={(event) => !isSecond(event) && onClear()}
                >
                  {text.clear}
                </Button>
              )
            )}
          </div>
          <Lines ref={list} lines={lines} readOnly={!!conflict} blocked={blocked?.itemId} onScroll={onScroll} />
        </div>

        {editing && conflict ? (
          <p role="alert" className="max-w-72 font-semibold text-destructive-text [grid-area:save] @max-[44rem]:max-w-none">
            {text.conflicts[conflict](editing.number)}
          </p>
        ) : (
          <button
            type="submit"
            disabled={!canSave}
            aria-busy={saving}
            onClick={(event) => {
              if (isSecond(event)) event.preventDefault()
            }}
            className="[grid-area:save] inline-flex h-13 items-center justify-center gap-2 self-start rounded-md bg-primary px-5 text-lg font-extrabold whitespace-nowrap text-primary-foreground tabular-nums transition-[background-color,scale] duration-150 hover:bg-primary-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-98 disabled:cursor-not-allowed disabled:bg-bar-off disabled:text-bar-off-foreground aria-busy:cursor-progress short:h-11"
          >
            {saving && <LoaderCircleIcon aria-hidden="true" className="size-5 animate-spin" />}
            {submitText(draft, saving, lines)}
          </button>
        )}
      </div>
    </form>
  )
}

/** So that an order with a dish that can't be sold can be saved. What the order
 *  being edited already had can stay. */
function whatToDo({ name, kept }: BarLine, editing: boolean): string {
  const text = es.orders.bar
  return kept > 0 ? text.lower(name, kept) : text.remove(name, editing)
}

function submitText({ editing }: Draft, saving: boolean, lines: BarLine[]): string {
  const text = es.orders.bar
  if (saving) return editing ? text.saving : text.registering
  const total = formatMoney(totalOf(lines))
  if (editing) return text.save(total)
  return lines.length > 0 ? text.register(total) : text.registerEmpty
}

function ServiceChoice({
  service,
  disabled,
  onChange,
}: {
  service: Service
  disabled: boolean
  onChange: (service: Service) => void
}) {
  const name = useId()
  const text = es.orders.bar
  return (
    <fieldset
      disabled={disabled}
      className="flex min-w-0 gap-1 disabled:pointer-events-none [grid-area:service]"
    >
      <legend className="sr-only">{text.service}</legend>
      {(['dine_in', 'takeaway'] as const).map((option) => (
        <label
          key={option}
          className={cn(
            PILL,
            'flex-1 justify-center px-2 text-center whitespace-nowrap has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
            disabled && 'text-muted-foreground',
            option === service && PILL_ON,
          )}
        >
          <input
            type="radio"
            name={name}
            className="sr-only"
            checked={option === service}
            onChange={() => onChange(option)}
          />
          {text.services[option]}
        </label>
      ))}
    </fieldset>
  )
}

/** Two rows of lines, or one where there is little space. More of them scroll.
 *  The height is always the same: if the bar grew with the order, the tiles
 *  would move away from under the finger. */
function Lines({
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
  // A new dish goes last, perhaps out of view.
  const count = lines.length
  const before = useRef(count)
  useEffect(() => {
    if (count > before.current) list.current?.lastElementChild?.scrollIntoView({ block: 'nearest' })
    before.current = count
  }, [count, list])
  // That one can be anywhere.
  useEffect(() => {
    if (blocked) list.current?.querySelector('[data-blocked]')?.scrollIntoView({ block: 'nearest' })
  }, [blocked, list])

  const text = es.orders.bar
  if (count === 0) {
    return (
      <div className={cn(LINES_HEIGHT, 'flex items-center gap-3 text-muted-foreground')}>
        <HandPlatterIcon aria-hidden="true" className="size-6 shrink-0 @max-[44rem]:hidden" />
        <div className="min-w-0 leading-tight">
          <p className="truncate">{text.empty}</p>
          <p className="truncate any-pointer-coarse:hidden">{text.emptyHint}</p>
          <p className="hidden truncate any-pointer-coarse:block">{text.emptyHintTouch}</p>
        </div>
      </div>
    )
  }
  return (
    <div className={cn(LINES_HEIGHT, 'relative')}>
      {/* The padding keeps the focus outline from being cut. */}
      <ul
        ref={list}
        className="absolute -inset-1.5 flex scroll-p-1.5 flex-wrap content-start gap-2 overflow-y-auto p-1.5"
        onScroll={onScroll}
      >
        {lines.map((line) => (
          <Line key={line.itemId} line={line} readOnly={readOnly} blocked={line.itemId === blocked} />
        ))}
      </ul>
    </div>
  )
}

function Line({ line, readOnly, blocked }: { line: BarLine; readOnly: boolean; blocked: boolean }) {
  const { dispatch } = useDraft()
  const text = es.orders.bar
  const { itemId, name, note, problem } = line
  return (
    <li
      data-blocked={blocked || undefined}
      className={cn(
        'flex min-h-13 max-w-full items-center gap-1 rounded-md border bg-bar-line px-2 duration-200 animate-in fade-in-50 zoom-in-95 short:min-h-11',
        problem && 'border-destructive',
      )}
    >
      {!readOnly && (
        <LineButton label={text.removeOne(name)} onClick={() => dispatch({ type: 'remove', itemId })}>
          <MinusIcon aria-hidden="true" className="size-4" />
        </LineButton>
      )}
      <div className="min-w-0 px-1 leading-tight font-semibold">
        <p data-line className={cn('truncate', readOnly && 'text-muted-foreground')}>
          <span className="tabular-nums">{es.orders.today.quantity(line.quantity)}</span> {name}
        </p>
        {note && (
          <p className="flex items-center gap-1 text-accent-foreground">
            <MessageSquareTextIcon aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="truncate">{note}</span>
          </p>
        )}
        {problem && (
          <p className="text-destructive-text">
            {problem === 'soldOut' ? es.orders.soldOut : text.hidden}
          </p>
        )}
      </div>
      {!readOnly && (
        <>
          <LineButton
            label={text.addOne(name)}
            disabled={!line.canAdd}
            onClick={() => dispatch({ type: 'add', itemId })}
          >
            <PlusIcon aria-hidden="true" className="size-4" />
          </LineButton>
          <NotePopover line={line} onNote={(note) => dispatch({ type: 'note', itemId, note })} />
        </>
      )}
    </li>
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
      className="grid h-10 w-9 shrink-0 place-items-center rounded-sm bg-bar-button text-card-foreground transition-colors hover:bg-bar-button-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-bar-button"
      onClick={onClick}
    >
      {children}
    </button>
  )
}
