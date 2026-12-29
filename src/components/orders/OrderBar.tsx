import { LoaderCircleIcon } from 'lucide-react'
import type { ComponentProps, MouseEvent, RefObject } from 'react'
import { totalOf, type BarLine, type Draft } from '@/lib/draft'
import { formatMoney } from '@/lib/money'
import { es } from '@/strings/es'
import { BarLines } from './BarLines'
import { BarSummary, isSecond } from './BarSummary'
import { CustomerField } from './CustomerField'
import { useDraft } from './DraftProvider'
import { ServiceChoice } from './ServiceChoice'
import { useOutOfView } from './useOutOfView'

/** The order being made or edited, and everything that will be saved. */
export function OrderBar({
  nameField,
  nameFocus,
  nameMissing,
  onSubmit,
  onClear,
  onDiscard,
}: {
  nameField: RefObject<HTMLInputElement | null>
  /** Hears when the name gets the focus and when it loses it. */
  nameFocus: Pick<ComponentProps<'input'>, 'onFocus' | 'onBlur'>
  /** Someone tried to save it without a name. */
  nameMissing: boolean
  onSubmit: () => void
  onClear: () => void
  onDiscard: () => void
}) {
  const { draft, lines, conflict, saving, undoing, dispatch } = useDraft()
  const { editing } = draft
  const text = es.orders.bar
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
      className="@container rounded-xl border border-bar-border bg-bar p-4 text-card-foreground shadow-md short:p-3 xl:flex xl:h-full xl:flex-col xl:gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (canSave) onSubmit()
      }}
    >
      <WhichOrder />
      {/* Below the menu, the lines have this title above them. */}
      <h2 className="hidden text-center text-section xl:block xl:short:hidden">{text.lines}</h2>
      <div className="order-bar xl:min-h-0 xl:flex-1">
        <CustomerField ref={nameField} focus={nameFocus} missing={nameMissing} />
        <ServiceChoice
          service={draft.service}
          disabled={!!conflict}
          onChange={(service) => dispatch({ type: 'service', service })}
        />
        <div className="flex min-h-0 min-w-0 flex-col gap-1 [grid-area:lines] @min-[44rem]:gap-2">
          <BarSummary above={above} below={below} blocked={blocked} onClear={onClear} onDiscard={onDiscard} />
          <BarLines ref={list} lines={lines} readOnly={!!conflict} blocked={blocked?.itemId} onScroll={onScroll} />
        </div>
        {editing && conflict ? (
          <p role="alert" className="max-w-72 font-medium text-destructive-text [grid-area:save] @max-[36rem]:max-w-none">
            {text.conflicts[conflict](editing.number)}
          </p>
        ) : (
          <SaveButton disabled={!canSave} text={submitText(draft, saving, lines)} />
        )}
      </div>
    </form>
  )
}

/** That it is a change to an order, or that another one waits. */
function WhichOrder() {
  const { draft: { editing }, waiting } = useDraft()
  const text = es.orders.bar
  if (!editing && waiting === 0) return null
  return (
    <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 short:flex-nowrap xl:mb-0 xl:flex-wrap xl:justify-center xl:text-center">
      {editing && (
        <p className="shrink-0 rounded-sm bg-accent px-2 py-0.5 font-medium text-accent-foreground">{text.editing(editing.number)}</p>
      )}
      {waiting > 0 && (
        <p title={text.waiting(waiting)} className="min-w-0 text-muted-foreground short:truncate xl:whitespace-normal">
          {text.waiting(waiting)}
        </p>
      )}
    </div>
  )
}

/** The only gold button of the view. */
function SaveButton({ disabled, text }: { disabled: boolean; text: string }) {
  const { saving } = useDraft()
  return (
    <button
      type="submit"
      disabled={disabled}
      aria-busy={saving}
      onClick={(event: MouseEvent) => {
        if (isSecond(event)) event.preventDefault()
      }}
      className="inline-flex h-13 items-center justify-center gap-2 self-end rounded-full border border-gold-edge @min-[44rem]:self-start bg-gold px-5 text-lg tracking-[0.025em] whitespace-nowrap text-gold-foreground shadow-sm tabular-nums transition-[filter,translate] duration-150 [grid-area:save] hover:brightness-96 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring active:translate-y-px disabled:cursor-not-allowed disabled:border-bar-border disabled:bg-bar-off disabled:bg-none disabled:text-bar-off-foreground disabled:shadow-none disabled:hover:brightness-100 aria-busy:cursor-progress short:h-11"
    >
      {saving && <LoaderCircleIcon aria-hidden="true" className="size-5 animate-spin" />}
      {text}
    </button>
  )
}

function submitText({ editing }: Draft, saving: boolean, lines: BarLine[]): string {
  const text = es.orders.bar
  if (saving) return editing ? text.saving : text.registering
  const total = formatMoney(totalOf(lines))
  if (editing) return text.save(total)
  return lines.length > 0 ? text.register(total) : text.registerEmpty
}
