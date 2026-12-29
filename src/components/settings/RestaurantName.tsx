import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { FieldError, TextField, useForm } from '@/components/ui/form'
import { useToast } from '@/components/ui/toast'
import { es } from '@/strings/es'

/** What the restaurant is called, on the ticket and in the app. */
export function RestaurantName({ saved, onSave }: { saved: string | null; onSave: (name: string) => Promise<void> }) {
  const { showDone } = useToast()
  const { form, errors, saving, refuse, clearError, save } = useForm<'name'>()
  /** What was typed and not saved yet. */
  const [draft, setDraft] = useState<string>()
  const text = es.restaurant
  const name = draft ?? saved ?? ''

  function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return refuse({ name: text.nameMissing })
    void save(
      async () => {
        await onSave(trimmed)
        setDraft(undefined)
        showDone(text.saved)
      },
      () => undefined,
    )
  }

  return (
    <form
      ref={form}
      noValidate
      aria-labelledby="restaurant-title"
      className="space-y-6"
      onSubmit={submit}
    >
      <h3 id="restaurant-title" className="text-section">
        {text.title}
      </h3>
      <TextField
        id="restaurant-name"
        label={text.name}
        maxLength={60}
        placeholder={text.namePlaceholder}
        error={errors.name}
        value={name}
        onChange={(event) => {
          setDraft(event.target.value)
          clearError('name')
        }}
      />
      {errors.form && <FieldError>{errors.form}</FieldError>}
      <Button type="submit" disabled={saving} aria-busy={saving}>
        {es.common.save}
      </Button>
    </form>
  )
}
