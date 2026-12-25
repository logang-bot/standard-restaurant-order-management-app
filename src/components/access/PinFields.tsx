import { useState } from 'react'
import { TextField } from '@/components/ui/form'
import { es } from '@/strings/es'

export type PinErrors = Partial<Record<'pin' | 'repeat', string>>

/** A new PIN typed twice in a form, shown as dots. */
export function usePinFields() {
  const [pin, setPin] = useState('')
  const [repeat, setRepeat] = useState('')

  /** What is wrong with them, or `undefined`. Empty is right unless `required`. */
  function check(required: boolean): PinErrors | undefined {
    if (!pin && !repeat && !required) return undefined
    if (!/^\d{4}$/.test(pin)) return { pin: es.employees.pinInvalid }
    if (repeat !== pin) return { repeat: es.employees.pinsDiffer }
    return undefined
  }

  return { pin, repeat, setPin, setRepeat, check }
}

export function PinFields({
  id,
  label,
  hint,
  fields,
  errors,
  onEdit,
}: {
  id: string
  label: string
  hint: string
  fields: ReturnType<typeof usePinFields>
  errors: PinErrors
  onEdit: (field: 'pin' | 'repeat') => void
}) {
  const field = {
    type: 'password',
    inputMode: 'numeric',
    // Keeps the browser from offering a saved password.
    autoComplete: 'new-password',
    maxLength: 4,
    className: 'w-28 tracking-widest',
  } as const
  const digits = (value: string) => value.replace(/\D/g, '')
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-6">
      <TextField
        {...field}
        id={id}
        label={label}
        hint={hint}
        error={errors.pin}
        value={fields.pin}
        onChange={(event) => {
          fields.setPin(digits(event.target.value))
          onEdit('pin')
        }}
      />
      <TextField
        {...field}
        id={`${id}-repeat`}
        label={es.employees.repeatPin}
        error={errors.repeat}
        value={fields.repeat}
        onChange={(event) => {
          fields.setRepeat(digits(event.target.value))
          onEdit('repeat')
        }}
      />
    </div>
  )
}
