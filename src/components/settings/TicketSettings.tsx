import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { FieldError, RadioPills, useForm } from '@/components/ui/form'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import type { TicketOptions } from '@/lib/restaurant'
import { es } from '@/strings/es'

/** The backend checks the same limits (backend/src/tickets/settings.rs). */
const MAX_CHARACTERS = 200
const MAX_LINES = 5

const PAPERS = [80, 58].map((mm) => ({ value: mm, label: es.settings.ticket.mm(mm) }))

/** As the backend saves it: the limits are for that. */
const cleaned = (text: string) =>
  text.trim().split('\n').map((line) => line.trimEnd()).join('\n')

const isTooLong = (text: string) =>
  [...text].length > MAX_CHARACTERS || text.split('\n').length > MAX_LINES

/** The texts of every ticket and the width of its paper, saved together. */
export function TicketSettings({
  saved,
  onSave,
}: {
  saved: TicketOptions
  onSave: (ticket: TicketOptions) => Promise<void>
}) {
  const { showDone } = useToast()
  const { form, errors, saving, refuse, clearError, save } = useForm<'header' | 'footer'>()
  /** What was changed and not saved yet. The rest follows other windows. */
  const [draft, setDraft] = useState<Partial<TicketOptions>>({})
  const text = es.settings.ticket
  const { header, footer, paperMm } = { ...saved, ...draft }

  function change(field: 'header' | 'footer', value: string) {
    setDraft((current) => ({ ...current, [field]: value }))
    clearError(field)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const ticket = { header: cleaned(header), footer: cleaned(footer), paperMm }
    if (isTooLong(ticket.header)) return refuse({ header: text.tooLong })
    if (isTooLong(ticket.footer)) return refuse({ footer: text.tooLong })
    void save(() => send(ticket), () => undefined)
  }

  async function send(ticket: TicketOptions) {
    await onSave(ticket)
    setDraft({})
    showDone(es.settings.saved)
  }

  return (
    <form ref={form} noValidate aria-labelledby="ticket-title" className="space-y-6" onSubmit={submit}>
      <div className="space-y-4">
        <h3 id="ticket-title" className="text-lg font-bold">
          {text.title}
        </h3>
        <p className="measure">{text.text}</p>
      </div>
      <LinesField
        id="ticket-header"
        label={text.header}
        hint={text.headerHint}
        placeholder={text.headerPlaceholder}
        error={errors.header}
        value={header}
        onChange={(value) => change('header', value)}
      />
      <LinesField
        id="ticket-footer"
        label={text.footer}
        hint={text.footerHint}
        placeholder={text.footerPlaceholder}
        error={errors.footer}
        value={footer}
        onChange={(value) => change('footer', value)}
      />
      <RadioPills
        legend={text.paper}
        options={PAPERS}
        value={paperMm}
        onChange={(mm) => setDraft((current) => ({ ...current, paperMm: mm }))}
      />
      {errors.form && <FieldError>{errors.form}</FieldError>}
      <Button type="submit" disabled={saving} aria-busy={saving}>
        {es.common.save}
      </Button>
    </form>
  )
}

function LinesField({
  id,
  label,
  hint,
  error,
  onChange,
  ...props
}: Omit<React.ComponentProps<typeof Textarea>, 'onChange'> & {
  id: string
  label: string
  hint: string
  error?: string
  onChange: (value: string) => void
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="flex-wrap leading-snug">
        {label}
        <span className="font-normal text-muted-foreground">{hint}</span>
      </Label>
      <Textarea
        id={id}
        rows={3}
        spellCheck={false}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : `${id}-limits`}
        onChange={(event) => onChange(event.target.value)}
        {...props}
      />
      {error ? (
        <FieldError id={`${id}-error`}>{error}</FieldError>
      ) : (
        <p id={`${id}-limits`} className="measure text-muted-foreground">
          {es.settings.ticket.limits}
        </p>
      )}
    </div>
  )
}
