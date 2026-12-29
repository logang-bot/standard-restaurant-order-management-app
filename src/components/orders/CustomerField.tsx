import { useId, type ComponentProps, type RefObject } from 'react'
import { Input } from '@/components/ui/input'
import { MAX_CUSTOMER_NAME } from '@/lib/draft'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { useDraft } from './DraftProvider'

/** Whose order it is. */
export function CustomerField({
  ref,
  focus,
  missing,
}: {
  ref: RefObject<HTMLInputElement | null>
  /** Hears when it gets the focus and when it loses it. */
  focus: Pick<ComponentProps<'input'>, 'onFocus' | 'onBlur'>
  /** Someone tried to save the order without it. */
  missing: boolean
}) {
  const { draft, conflict, dispatch } = useDraft()
  const id = useId()
  const text = es.orders.bar
  return (
    <div
      inert={!!conflict}
      className={cn('flex flex-col gap-1 [grid-area:name] @min-[44rem]:gap-2', conflict && 'text-muted-foreground')}
    >
      <label
        htmlFor={id}
        className="sr-only min-h-10 items-center font-medium @min-[44rem]:not-sr-only @min-[44rem]:flex"
      >
        {text.customer}
      </label>
      <Input
        ref={ref}
        id={id}
        className={cn(
          'h-13 bg-background text-lg font-medium text-ellipsis short:h-11 @max-[44rem]:max-xl:text-base xl:h-11 xl:px-4 xl:text-xl',
          missing && 'placeholder:text-destructive-text',
          conflict && 'text-muted-foreground',
        )}
        maxLength={MAX_CUSTOMER_NAME}
        autoComplete="off"
        spellCheck={false}
        placeholder={missing ? text.customerMissing : text.customerPlaceholder}
        aria-invalid={missing}
        aria-describedby={missing ? `${id}-missing` : undefined}
        value={draft.customerName}
        {...focus}
        onChange={(event) => dispatch({ type: 'name', customerName: event.target.value })}
      />
      {missing && (
        <span id={`${id}-missing`} role="alert" className="sr-only">
          {text.customerMissing}
        </span>
      )}
    </div>
  )
}
