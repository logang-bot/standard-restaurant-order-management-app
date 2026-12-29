import type { MouseEvent } from 'react'
import { Button } from '@/components/ui/button'
import { countOf, isEmpty, type BarLine } from '@/lib/draft'
import { es } from '@/strings/es'
import { useDraft } from './DraftProvider'

/** Whether it is the second click of a double click. The first one can have put
 *  another order in the bar, or a reason to look at it again. */
export const isSecond = (event: MouseEvent) => event.detail > 1

/** Above the lines: how many products there are, or what keeps the order from
 *  being saved, and the way out of it. One row below the menu, whatever it says,
 *  or the bar would grow. */
export function BarSummary({
  above,
  below,
  blocked,
  onClear,
  onDiscard,
}: {
  /** How many lines are out of view. */
  above: number
  below: number
  /** The dish that keeps the order from being saved. */
  blocked: BarLine | undefined
  onClear: () => void
  onDiscard: () => void
}) {
  const { draft, lines } = useDraft()
  const { editing } = draft
  const text = es.orders.bar
  const count = countOf(lines)
  const problem = blocked && whatToDo(blocked, !!editing)
  return (
    <div className="flex min-h-8 items-center gap-x-3 @min-[44rem]:min-h-10 xl:min-h-10">
      {/* A narrow bar has no room for it. At the side it is the title. */}
      <span className="font-medium @max-[44rem]:sr-only xl:hidden">{text.lines}</span>
      {count > 0 && !blocked && (
        <span className="min-w-0 truncate text-note text-muted-foreground xl:text-sm xl:leading-tight xl:whitespace-normal">
          {[text.count(count), outOfView(above, below)].filter(Boolean).join(' · ')}
        </span>
      )}
      {/* Always in the page, so screen readers announce it when it appears. */}
      <span role="status" title={problem} className="min-w-0 truncate text-destructive-text xl:leading-tight xl:whitespace-normal">
        {problem}
      </span>
      {editing ? (
        <Button type="button" variant="outline" className="-my-1 ml-auto" onClick={(event) => !isSecond(event) && onDiscard()}>
          {text.discard}
        </Button>
      ) : (
        !isEmpty(draft) && (
          <Button
            type="button"
            variant="ghost"
            className="-my-1 ml-auto text-muted-foreground xl:-mr-2"
            onClick={(event) => !isSecond(event) && onClear()}
          >
            {text.clear}
          </Button>
        )
      )}
    </div>
  )
}

function outOfView(above: number, below: number) {
  const text = es.orders.bar
  return [above > 0 && text.above(above), below > 0 && text.below(below)].filter(Boolean).join(', ')
}

/** So that an order with a dish that can't be sold can be saved. What the order
 *  being edited already had can stay. */
function whatToDo({ name, kept }: BarLine, editing: boolean): string {
  const text = es.orders.bar
  return kept > 0 ? text.lower(name, kept) : text.remove(name, editing)
}
