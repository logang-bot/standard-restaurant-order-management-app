import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { ApiError, Cancelled, errorMessage } from '@/lib/api'
import { es } from '@/strings/es'
import { cn } from '@/lib/utils'

/** Shared by the filter's buttons and the forms' radio buttons. */
export const PILL =
  'inline-flex min-h-10 max-w-full items-center gap-2 rounded-md border bg-card px-3 py-1.5 text-left font-semibold text-card-foreground transition-colors hover:bg-secondary'
export const PILL_ON = 'border-primary bg-accent text-accent-foreground hover:bg-accent'

/** Error text by field, or under `form` when it belongs to none. */
export type FormErrors<Field extends string> = Partial<Record<Field | 'form', string>>

/** Errors and saving for a form. */
export function useForm<Field extends string>() {
  const [errors, setErrors] = useState<FormErrors<Field>>({})
  const [saving, setSaving] = useState(false)
  // State is too late to stop a second submit before the next render.
  const busy = useRef(false)
  const form = useRef<HTMLFormElement>(null)
  /** Increases with each refusal, to move the focus once for each. */
  const [refusals, setRefusals] = useState(0)

  useEffect(() => {
    if (refusals === 0) return
    const find = (selector: string) => form.current?.querySelector<HTMLElement>(selector)
    const wrong =
      find('[aria-invalid="true"], [data-invalid="true"] :is(button, input:checked)') ??
      find('[data-invalid="true"] input')
    // The button lost the focus while it was disabled.
    const save = find('[type="submit"]')
    ;(wrong ?? save)?.focus()
  }, [refusals])

  function refuse(next: FormErrors<Field>) {
    setErrors(next)
    setRefusals((n) => n + 1)
  }

  function clearError(field: Field) {
    setErrors((current) => ({ ...current, [field]: undefined, form: undefined }))
  }

  /** Runs `request` unless one is running. `fieldOf` says where a refusal is
   *  shown. Resolves to whether it was saved. */
  async function save(
    request: () => Promise<void>,
    fieldOf: (code: string) => Field | undefined,
  ): Promise<void> {
    if (busy.current) return
    busy.current = true
    setSaving(true)
    setErrors({})
    try {
      await request()
    } catch (err) {
      // Only gives the focus back to the button.
      if (err instanceof Cancelled) return refuse({})
      const code = err instanceof ApiError ? err.code : 'unknown'
      refuse({ [fieldOf(code) ?? 'form']: errorMessage(code) } as FormErrors<Field>)
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  return { form, errors, saving, refuse, clearError, save }
}

/** Gives the focus back when a dialog closes: to what had it when it opened, or
 *  to `returnFocus` where that one is gone by then, such as an entry of a menu.
 *  It isn't scrolled into view: what was saved can have taken it far away. */
export function useFocusReturn(returnFocus?: () => HTMLElement | null) {
  const [opener] = useState(() => document.activeElement)
  return (event: Event) => {
    event.preventDefault()
    const target = returnFocus ? returnFocus() : opener
    if (target instanceof HTMLElement) target.focus({ preventScroll: true })
  }
}

/** A dialog with a form. The buttons, and an error that belongs to no field,
 *  stay in view while long forms scroll. */
export function FormDialog({
  title,
  submitLabel,
  submitIcon,
  closeLabel = es.common.cancel,
  danger = false,
  form,
  saving,
  error,
  returnFocus,
  onSubmit,
  onClose,
  children,
}: {
  title: string
  /** Without it, the form can only be closed. */
  submitLabel?: string
  submitIcon?: ReactNode
  closeLabel?: string
  /** What it does can't be undone. */
  danger?: boolean
  form: React.RefObject<HTMLFormElement | null>
  saving: boolean
  error?: string
  /** What gets the focus when it has closed, if it isn't what opened it. */
  returnFocus?: () => HTMLElement | null
  onSubmit: () => void
  onClose: () => void
  children: ReactNode
}) {
  const giveFocusBack = useFocusReturn(returnFocus)
  function submit(event: FormEvent) {
    event.preventDefault()
    onSubmit()
  }
  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent
        className="flex max-h-[94vh] flex-col gap-0 p-0 sm:max-w-xl"
        aria-describedby={undefined}
        onInteractOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={giveFocusBack}
      >
        <DialogTitle className="px-6 pt-6 pb-2">{title}</DialogTitle>
        <form ref={form} noValidate className="flex min-h-0 flex-col" onSubmit={submit}>
          <div className="min-h-0 space-y-6 overflow-y-auto px-6 py-4">{children}</div>
          <div className="space-y-4 border-t px-6 py-4">
            {error && <FieldError>{error}</FieldError>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
                {closeLabel}
              </Button>
              {submitLabel && (
                <Button type="submit" variant={danger ? 'destructive' : 'default'} disabled={saving} aria-busy={saving}>
                  {submitIcon}
                  {submitLabel}
                </Button>
              )}
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** A labelled text field with its error. */
export function TextField({
  id,
  label,
  hint,
  error,
  prefix,
  ...props
}: React.ComponentProps<typeof Input> & {
  id: string
  label: string
  hint?: string
  error?: string
  prefix?: string
}) {
  const input = (
    <Input
      id={id}
      autoComplete="off"
      spellCheck={false}
      aria-invalid={!!error}
      aria-describedby={error ? `${id}-error` : undefined}
      {...props}
    />
  )
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="flex-wrap leading-snug">
        {label}
        {hint && <span className="font-normal text-muted-foreground">{hint}</span>}
      </Label>
      {prefix ? (
        <div className="relative w-48">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-semibold text-muted-foreground"
          >
            {prefix}
          </span>
          {input}
        </div>
      ) : (
        input
      )}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  )
}

/** A switch with its text and its error. */
export function SwitchField({
  label,
  hint,
  checked,
  disabled,
  onChange,
  error,
}: {
  label: string
  hint?: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
  error?: string
}) {
  const id = useId()
  return (
    <div data-invalid={!!error}>
      <label
        className={cn(
          // `relative` holds the switch's hidden checkbox, which would
          // otherwise make the page taller than a short window.
          'relative flex min-h-10 w-fit items-center gap-3 font-semibold',
          disabled && 'text-muted-foreground',
        )}
      >
        <Switch
          checked={checked}
          disabled={disabled}
          aria-describedby={hint ? id : undefined}
          onCheckedChange={onChange}
        />
        {label}
      </label>
      {hint && (
        <p id={id} className="measure text-muted-foreground">
          {hint}
        </p>
      )}
      {error && <FieldError>{error}</FieldError>}
    </div>
  )
}

/** One choice of several, all in view. `relative` holds each hidden input, as in
 *  `SwitchField`. */
export function RadioPills<T extends string | number>({
  legend,
  options,
  value,
  onChange,
  error,
}: {
  legend: string
  options: { value: T; label: string; mark?: ReactNode }[]
  /** `undefined` until something is chosen. */
  value: T | undefined
  onChange: (value: T) => void
  error?: string
}) {
  const id = useId()
  return (
    <fieldset
      className="min-w-0 space-y-2"
      data-invalid={!!error}
      aria-describedby={error ? `${id}-error` : undefined}
    >
      <legend className="font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              PILL,
              'relative has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
              option.value === value && PILL_ON,
            )}
          >
            <input
              type="radio"
              name={id}
              className="sr-only"
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {option.mark}
            <span className="min-w-0 wrap-anywhere">{option.label}</span>
          </label>
        ))}
      </div>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </fieldset>
  )
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="measure text-destructive-text">
      {children}
    </p>
  )
}
