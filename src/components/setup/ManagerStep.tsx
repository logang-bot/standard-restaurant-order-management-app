import { useState, type FormEvent } from 'react'
import { PinFields, usePinFields } from '@/components/access/PinFields'
import { useConnection } from '@/components/ConnectionProvider'
import { Button } from '@/components/ui/button'
import { FieldError, TextField, useForm } from '@/components/ui/form'
import { useAccess } from '@/lib/access'
import { useBackupStatus, type BackupStatus } from '@/lib/backups'
import { es } from '@/strings/es'
import { Step, StepActions } from './Step'

/** The first manager. Creating them ends the setup. */
export function ManagerStep({
  number,
  missing,
  allowSaving,
  onBack,
}: {
  number?: number
  /** There is data, or everything else is done: say that a manager is missing. */
  missing: boolean
  allowSaving: () => Promise<void>
  onBack?: () => void
}) {
  const { api } = useConnection()
  const { saveEmployee } = useAccess()
  const { status, setStatus } = useBackupStatus()
  const { form, errors, saving, refuse, clearError, save } = useForm<'name' | 'pin' | 'repeat'>()
  const [name, setName] = useState('')
  const pins = usePinFields()
  const text = es.setup

  function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return refuse({ name: text.managerNameMissing })
    const wrong = pins.check(true)
    if (wrong) return refuse(wrong)
    void save(
      async () => {
        await allowSaving()
        await saveEmployee('POST', '/api/employees', {
          name: trimmed,
          role: 'manager',
          pin: pins.pin,
        })
        if (status?.folder) takeFirstBackup()
      },
      (code) => (code === 'employee_name_taken' ? 'name' : undefined),
    )
  }

  /** Nothing waits for it. The backend records a failure, and the header warns. */
  function takeFirstBackup() {
    api
      .send<{ status: BackupStatus }>('POST', '/api/backups')
      .then((taken) => setStatus(taken.status))
      .catch(() => {})
  }

  return (
    <Step
      title={text.managerTitle}
      text={missing ? text.noManager : text.managerText}
      number={number}
    >
      <form ref={form} noValidate className="space-y-6" onSubmit={submit}>
        <TextField
          id="manager-name"
          label={es.menu.name}
          maxLength={40}
          placeholder={text.managerPlaceholder}
          error={errors.name}
          value={name}
          onChange={(event) => {
            setName(event.target.value)
            clearError('name')
          }}
        />
        <PinFields
          id="manager-pin"
          label={es.employees.pin}
          hint={es.employees.pinHint}
          fields={pins}
          errors={errors}
          onEdit={clearError}
        />
        {errors.form && <FieldError>{errors.form}</FieldError>}
        <StepActions onBack={onBack}>
          <Button type="submit" disabled={saving} aria-busy={saving}>
            {text.createManager}
          </Button>
        </StepActions>
      </form>
    </Step>
  )
}
