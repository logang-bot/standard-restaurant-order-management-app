import { useState } from 'react'
import { SwitchField, TextField, useForm } from '@/components/ui/form'
import { FormDialog } from '@/components/ui/form-dialog'
import { useToast } from '@/components/ui/toast'
import { ApiError } from '@/lib/api'
import { formatDay } from '@/lib/dates'
import { MAX_TABLE_NAME, validSeats, type ChangeTables, type DiningTable } from '@/lib/diningTables'
import { es } from '@/strings/es'

/** The first day that keeps a table from being hidden, if that is why. */
const reservedDay = (err: unknown) =>
  err instanceof ApiError && err.code === 'table_has_reservations' ? (err.data as { day: string }).day : undefined

const fieldOf = (code: string) => (code === 'table_name_taken' ? 'name' : undefined)

/** Creates a table, or edits `table`. */
export function TableForm({
  table,
  change,
  onClose,
  onSaved,
}: {
  table?: DiningTable
  change: ChangeTables
  onClose: () => void
  onSaved: (id: number) => void
}) {
  const { showDone } = useToast()
  const { form, errors, saving, refuse, clearError, save } = useForm<'name' | 'seats' | 'visible'>()
  /** As it was when the form opened: only what differs from it is sent. */
  const [initial] = useState({ name: table?.name ?? '', seats: table?.seats, active: table?.active ?? true })
  const [name, setName] = useState(initial.name)
  const [seats, setSeats] = useState(String(initial.seats ?? ''))
  const [active, setActive] = useState(initial.active)
  const text = es.tables
  const trimmed = name.trim()

  function submit() {
    const missing = {
      ...(!trimmed && { name: text.nameMissing }),
      ...(!validSeats(seats) && { seats: text.seatsInvalid }),
    }
    if (Object.keys(missing).length > 0) return refuse(missing)
    if (!table) return void save(create, fieldOf)
    const changes = {
      ...(trimmed !== initial.name && { name: trimmed }),
      ...(Number(seats) !== initial.seats && { seats: Number(seats) }),
      ...(active !== initial.active && { active }),
    }
    if (Object.keys(changes).length === 0) return onClose()
    void save(() => edit(table.id, changes), fieldOf)
  }

  async function create() {
    const id = await change('POST', '', { name: trimmed, seats: Number(seats) })
    showDone(text.created(trimmed))
    onSaved(id)
  }

  async function edit(id: number, changes: Partial<DiningTable>) {
    try {
      await change('PATCH', `/${id}`, changes)
    } catch (err) {
      const day = reservedDay(err)
      if (!day) throw err
      return refuse({ visible: text.reservedOn(formatDay(day)) })
    }
    const done = active === initial.active ? text.saved : active ? text.shownDone : text.hiddenDone
    showDone(done(trimmed))
    onSaved(id)
  }

  return (
    <FormDialog
      title={table ? text.edit : text.new}
      submitLabel={table ? es.menu.saveChanges : text.create}
      form={form}
      saving={saving}
      error={errors.form}
      onSubmit={submit}
      onClose={onClose}
    >
      <TextField
        id="table-name"
        label={es.menu.name}
        maxLength={MAX_TABLE_NAME}
        placeholder={text.namePlaceholder}
        error={errors.name}
        value={name}
        onChange={(event) => {
          setName(event.target.value)
          clearError('name')
        }}
      />
      <TextField
        id="table-seats"
        label={text.seats}
        inputMode="numeric"
        maxLength={4}
        className="w-28 tabular-nums"
        error={errors.seats}
        value={seats}
        onChange={(event) => {
          setSeats(event.target.value)
          clearError('seats')
        }}
      />
      {table && (
        <SwitchField
          label={text.visible}
          checked={active}
          error={errors.visible}
          onChange={(next) => {
            setActive(next)
            clearError('visible')
          }}
        />
      )}
    </FormDialog>
  )
}
