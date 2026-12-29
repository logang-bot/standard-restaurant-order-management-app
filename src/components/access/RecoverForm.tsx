import { useState } from 'react'
import { RadioPills, TextField, useForm } from '@/components/ui/form'
import { FormDialog } from '@/components/ui/form-dialog'
import { useAccess } from '@/lib/access'
import { es } from '@/strings/es'
import { PinFields, usePinFields } from './PinFields'

/** *Olvidé mi PIN*: the recovery code gives a manager a new PIN and opens
 *  Administrar. */
export function RecoverForm({
  submitLabel = es.access.recoverSubmit,
  onRecovered,
  onCancel,
}: {
  submitLabel?: string
  onRecovered: () => void
  onCancel: () => void
}) {
  const { data, recover } = useAccess()
  const managers = data?.employees.filter((e) => e.active && e.role === 'manager') ?? []
  const { form, errors, saving, refuse, clearError, save } = useForm<
    'code' | 'manager' | 'pin' | 'repeat'
  >()
  const [code, setCode] = useState('')
  const [chosen, setChosen] = useState<number>()
  const pins = usePinFields()
  const text = es.access
  const manager = managers.length === 1 ? managers[0]!.id : chosen

  function submit() {
    if (!code.trim()) return refuse({ code: text.codeMissing })
    if (manager === undefined) return refuse({ manager: text.managerMissing })
    const wrong = pins.check(true)
    if (wrong) return refuse(wrong)
    void save(
      async () => {
        await recover(code, manager, pins.pin)
        onRecovered()
      },
      (error) =>
        error === 'recovery_code_wrong' || error === 'pin_locked' ? 'code'
        : error === 'employee_not_found' ? 'manager'
        : undefined,
    )
  }

  return (
    <FormDialog
      title={text.recoverTitle}
      submitLabel={submitLabel}
      form={form}
      saving={saving}
      error={errors.form}
      onSubmit={submit}
      onClose={onCancel}
    >
      <p className="text-center text-pretty">{text.recoverHint}</p>
      <TextField
        id="recovery-code"
        label={text.code}
        placeholder={text.codePlaceholder}
        className="font-mono uppercase placeholder:font-sans placeholder:normal-case"
        error={errors.code}
        value={code}
        onChange={(event) => {
          setCode(event.target.value)
          clearError('code')
        }}
      />
      <RadioPills
        legend={text.manager}
        options={managers.map(({ id, name }) => ({ value: id, label: name }))}
        value={manager}
        error={errors.manager}
        onChange={(id) => {
          setChosen(id)
          clearError('manager')
        }}
      />
      <PinFields
        id="recovery-pin"
        label={es.employees.newPin}
        hint={es.employees.pinHint}
        fields={pins}
        errors={errors}
        onEdit={clearError}
      />
    </FormDialog>
  )
}
