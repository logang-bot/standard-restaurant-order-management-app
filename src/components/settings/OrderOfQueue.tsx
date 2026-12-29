import { ChevronRightIcon } from 'lucide-react'
import { Fragment, useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { FieldError, useForm } from '@/components/ui/form'
import { useToast } from '@/components/ui/toast'
import { useOrders, type QueueOrder } from '@/lib/orders'
import { GROUPS } from '@/lib/queue'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'

/** How the orders in progress are grouped. */
export function OrderOfQueue() {
  const { list, saveSettings } = useOrders()
  const { showDone } = useToast()
  const { form, errors, saving, clearError, save } = useForm<'order'>()
  /** What was chosen and not saved yet. */
  const [draft, setDraft] = useState<QueueOrder>()
  const id = useId()
  const text = es.settings
  // The section above already says when the orders can't be loaded.
  if (!list) return null
  const chosen = draft ?? list.queueOrder

  function submit(event: FormEvent) {
    event.preventDefault()
    void save(
      async () => {
        await saveSettings({ queueOrder: chosen })
        setDraft(undefined)
        showDone(text.saved)
      },
      () => undefined,
    )
  }

  return (
    <form ref={form} noValidate aria-labelledby={id} className="space-y-6" onSubmit={submit}>
      <div className="space-y-4">
        <h3 id={id} className="text-section">
          {text.queueTitle}
        </h3>
        <p className="measure">{text.queueText}</p>
      </div>
      <div role="radiogroup" aria-labelledby={id} className="grid gap-4 md:grid-cols-2">
        {(['ready_first', 'new_first'] as const).map((option) => (
          <label
            key={option}
            className={cn(
              'flex gap-3 rounded-md border bg-card p-4 text-card-foreground transition-colors holds-key-focus:outline-3 holds-key-focus:outline-offset-2 holds-key-focus:outline-ring',
              option === chosen ? 'border-primary bg-accent' : 'hover:bg-secondary',
            )}
          >
            <input
              type="radio"
              name={id}
              className="mt-0.5 size-5 shrink-0 accent-primary outline-none"
              aria-labelledby={`${id}-${option}`}
              aria-describedby={`${id}-${option}-text`}
              checked={option === chosen}
              onChange={() => {
                setDraft(option)
                clearError('order')
              }}
            />
            <span className="space-y-2">
              <span id={`${id}-${option}`} className="block font-medium">
                {text.queueOrders[option].name}
              </span>
              <span id={`${id}-${option}-text`} className="block">
                {text.queueOrders[option].text}
              </span>
              <span data-order className="flex flex-wrap items-center gap-1 font-medium">
                {GROUPS[option].map((status, i) => (
                  <Fragment key={status}>
                    {i > 0 && <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />}
                    <span>{es.orders.today.status[status]}</span>
                  </Fragment>
                ))}
              </span>
            </span>
          </label>
        ))}
      </div>
      {errors.form && <FieldError>{errors.form}</FieldError>}
      <Button type="submit" disabled={saving} aria-busy={saving}>
        {es.common.save}
      </Button>
    </form>
  )
}
