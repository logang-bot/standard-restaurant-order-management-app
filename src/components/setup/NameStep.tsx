import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { FieldError, TextField, useForm } from '@/components/ui/form'
import { es } from '@/strings/es'
import { Step, StepActions } from './Step'

export function NameStep({
  number,
  name: savedName,
  onSave,
  onBack,
  onNext,
}: {
  number?: number
  name: string | null
  onSave: (name: string) => Promise<void>
  onBack?: () => void
  onNext: () => void
}) {
  const { form, errors, saving, refuse, clearError, save } = useForm<'name'>()
  const [name, setName] = useState(savedName ?? '')
  const text = es.setup

  function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return refuse({ name: es.restaurant.nameMissing })
    void save(
      async () => {
        await onSave(trimmed)
        onNext()
      },
      () => undefined,
    )
  }

  return (
    <Step title={text.nameTitle} text={text.nameText} number={number}>
      <form ref={form} noValidate className="space-y-6" onSubmit={submit}>
        <TextField
          id="restaurant-name"
          label={es.restaurant.name}
          maxLength={60}
          placeholder={es.restaurant.namePlaceholder}
          error={errors.name}
          value={name}
          onChange={(event) => {
            setName(event.target.value)
            clearError('name')
          }}
        />
        {errors.form && <FieldError>{errors.form}</FieldError>}
        <StepActions onBack={onBack}>
          <Button type="submit" disabled={saving} aria-busy={saving}>
            {text.continue}
          </Button>
        </StepActions>
      </form>
    </Step>
  )
}
