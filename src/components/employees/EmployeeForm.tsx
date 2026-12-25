import { useState } from 'react'
import { PinFields, usePinFields } from '@/components/access/PinFields'
import { FormDialog, RadioPills, SwitchField, TextField, useForm } from '@/components/ui/form'
import { useToast } from '@/components/ui/toast'
import { useAccess, type Employee, type Role } from '@/lib/access'
import { errorMessage } from '@/lib/api'
import { es } from '@/strings/es'

type Field = 'name' | 'role' | 'pin' | 'repeat' | 'active'

const ROLES: Role[] = ['receptionist', 'manager']

/** Creates an employee, or edits `employee`. */
export function EmployeeForm({
  employee,
  onClose,
  onSaved,
}: {
  employee?: Employee
  onClose: () => void
  onSaved: (id: number) => void
}) {
  const { data, saveEmployee } = useAccess()
  const { showDone } = useToast()
  const { form, errors, saving, refuse, clearError, save } = useForm<Field>()
  // As it was when the form opened: only what differs from it is sent. The
  // first manager's form also stays one after another window creates them.
  const [initial] = useState(() => {
    const first = !employee && data?.hasManager === false
    return {
      first,
      name: employee?.name ?? '',
      role: employee?.role ?? (first ? 'manager' : 'receptionist'),
      active: employee?.active ?? true,
      hasPin: employee?.hasPin ?? false,
    }
  })
  const [name, setName] = useState(initial.name)
  const [role, setRole] = useState<Role>(initial.role)
  const [active, setActive] = useState(initial.active)
  const [removing, setRemoving] = useState(false)
  const pins = usePinFields()
  const text = es.employees
  const trimmed = name.trim()
  const canRemove = initial.hasPin && role === 'receptionist'
  const removePin = canRemove && removing
  const needsPin = role === 'manager' && !initial.hasPin

  function submit() {
    if (!trimmed) return refuse({ name: text.nameMissing })
    if (!removePin) {
      if (needsPin && !pins.pin) return refuse({ pin: errorMessage('manager_needs_pin') })
      const wrong = pins.check(false)
      if (wrong) return refuse(wrong)
    }
    const pin = removePin ? { pin: null } : pins.pin ? { pin: pins.pin } : {}
    if (!employee) {
      return void save(async () => {
        const id = await saveEmployee('POST', '/api/employees', { name: trimmed, role, ...pin })
        showDone(text.created(trimmed))
        onSaved(id)
      }, fieldOf)
    }
    const changes = {
      ...(trimmed !== initial.name && { name: trimmed }),
      ...(role !== initial.role && { role }),
      ...(active !== initial.active && { active }),
      ...pin,
    }
    if (Object.keys(changes).length === 0) return onClose()
    void save(async () => {
      const id = await saveEmployee('PATCH', `/api/employees/${employee.id}`, changes)
      const done = active === initial.active ? text.saved : active ? text.reactivated : text.deactivated
      showDone(done(trimmed))
      onSaved(id)
    }, fieldOf)
  }

  function fieldOf(code: string): Field | undefined {
    if (code === 'employee_name_taken') return 'name'
    if (code === 'manager_needs_pin') return 'pin'
    if (code === 'first_manager_needed') return 'role'
    if (code === 'last_manager') return active === initial.active ? 'role' : 'active'
    return undefined
  }

  return (
    <FormDialog
      title={employee ? text.edit : initial.first ? text.createManager : text.new}
      submitLabel={employee ? es.menu.saveChanges : initial.first ? text.createManager : text.create}
      form={form}
      saving={saving}
      error={errors.form}
      onSubmit={submit}
      onClose={onClose}
    >
      <TextField
        id="employee-name"
        label={es.menu.name}
        maxLength={40}
        placeholder={text.namePlaceholder}
        error={errors.name}
        value={name}
        onChange={(event) => {
          setName(event.target.value)
          clearError('name')
        }}
      />
      {initial.first ? (
        <div className="space-y-2">
          <p className="font-semibold">{text.role}</p>
          <p>{text.firstRole}</p>
        </div>
      ) : (
        <RadioPills
          legend={text.role}
          options={ROLES.map((value) => ({ value, label: es.access.roles[value] }))}
          value={role}
          error={errors.role}
          onChange={(next) => {
            setRole(next)
            clearError('role')
          }}
        />
      )}
      {!removePin && (
        <PinFields
          id="employee-pin"
          label={initial.hasPin ? text.newPin : text.pin}
          hint={
            initial.hasPin ? text.newPinHint
            : needsPin ? text.pinHint
            : text.pinOptionalHint
          }
          fields={pins}
          errors={errors}
          onEdit={clearError}
        />
      )}
      {canRemove && (
        <SwitchField
          label={text.removePin}
          hint={text.removePinHint}
          checked={removing}
          onChange={setRemoving}
        />
      )}
      {employee && (
        <SwitchField
          label={text.active}
          hint={text.activeHint}
          checked={active}
          error={errors.active}
          onChange={(next) => {
            setActive(next)
            clearError('active')
          }}
        />
      )}
    </FormDialog>
  )
}
