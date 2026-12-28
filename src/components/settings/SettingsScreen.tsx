import { ChevronRightIcon } from 'lucide-react'
import { Fragment, useId, useState, type FormEvent } from 'react'
import { LoadFailed, ScreenHeading } from '@/components/manage/parts'
import { Button } from '@/components/ui/button'
import { FieldError, SwitchField, TextField, useForm } from '@/components/ui/form'
import { useToast } from '@/components/ui/toast'
import { useAccess, type AccessData } from '@/lib/access'
import { useOrders, type QueueOrder } from '@/lib/orders'
import { GROUPS } from '@/lib/queue'
import { useRestaurant } from '@/lib/restaurant'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { ConfirmDialog } from './ConfirmDialog'
import { MinutesField, validMinutes } from './MinutesField'
import { PinFreeMode } from './PinFreeMode'
import { ReservationHours } from './ReservationHours'
import { TicketSettings } from './TicketSettings'

const DEFAULT_MINUTES = 10

interface Draft {
  requirePin: boolean
  idleLock: boolean
  minutes: string
}

/** *Ajustes*: the restaurant's name, the ticket, the duplicate warning, the order of the
 *  queue, the hours of the reservations, PIN login, the idle lock, the PIN-free mode and the recovery code. */
export function SettingsScreen() {
  const { data } = useAccess()
  return (
    <div className="max-w-3xl space-y-12">
      <ScreenHeading title={es.settings.title} />
      <AboutRestaurant />
      <DuplicateWindow />
      <OrderOfQueue />
      <ReservationHours />
      {data && <PinSettings data={data} />}
      {data && <PinFreeMode data={data} />}
      {data && <RecoveryCode />}
    </div>
  )
}

/** Its name and its ticket: both go on the ticket. */
function AboutRestaurant() {
  const { restaurant, failed, retry, saveName, saveTicket } = useRestaurant()
  if (failed) return <LoadFailed text={es.restaurant.loadFailed} onRetry={retry} />
  if (!restaurant) return null
  return (
    <>
      <RestaurantName saved={restaurant.name} onSave={saveName} />
      <TicketSettings saved={restaurant.ticket} onSave={saveTicket} />
    </>
  )
}

function RestaurantName({ saved, onSave }: { saved: string | null; onSave: (name: string) => Promise<void> }) {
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
      <h3 id="restaurant-title" className="text-lg font-bold">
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

/** For how long an order counts for the duplicate warning. */
function DuplicateWindow() {
  const { list, failed, retry, saveSettings } = useOrders()
  const { showDone } = useToast()
  const { form, errors, saving, refuse, clearError, save } = useForm<'minutes'>()
  /** What was typed and not saved yet. */
  const [draft, setDraft] = useState<string>()
  const text = es.settings
  const minutes = draft ?? String(list?.duplicateMinutes ?? '')

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!validMinutes(minutes)) return refuse({ minutes: text.idleMinutesInvalid })
    void save(
      async () => {
        await saveSettings({ duplicateMinutes: Number(minutes) })
        setDraft(undefined)
        showDone(text.saved)
      },
      () => undefined,
    )
  }

  if (failed) return <LoadFailed text={es.orders.today.loadFailed} onRetry={retry} />
  if (!list) return null
  return (
    <form
      ref={form}
      noValidate
      aria-labelledby="duplicates-title"
      className="space-y-6"
      onSubmit={submit}
    >
      <div className="space-y-4">
        <h3 id="duplicates-title" className="text-lg font-bold">
          {text.duplicatesTitle}
        </h3>
        <p className="measure">{text.duplicatesText}</p>
      </div>
      <MinutesField
        id="duplicate-minutes"
        label={text.duplicateMinutes}
        error={errors.minutes}
        value={minutes}
        onChange={(next) => {
          setDraft(next)
          clearError('minutes')
        }}
      />
      {errors.form && <FieldError>{errors.form}</FieldError>}
      <Button type="submit" disabled={saving} aria-busy={saving}>
        {es.common.save}
      </Button>
    </form>
  )
}

/** How the orders in progress are grouped. */
function OrderOfQueue() {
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
        <h3 id={id} className="text-lg font-bold">
          {text.queueTitle}
        </h3>
        <p className="measure">{text.queueText}</p>
      </div>
      <div role="radiogroup" aria-labelledby={id} className="grid gap-4 md:grid-cols-2">
        {(['ready_first', 'new_first'] as const).map((option) => (
          <label
            key={option}
            className={cn(
              'flex gap-3 rounded-md border bg-card p-4 text-card-foreground transition-colors has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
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
              <span id={`${id}-${option}`} className="block font-bold">
                {text.queueOrders[option].name}
              </span>
              <span id={`${id}-${option}-text`} className="block">
                {text.queueOrders[option].text}
              </span>
              <span data-order className="flex flex-wrap items-center gap-1 font-semibold">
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

function PinSettings({ data }: { data: AccessData }) {
  const { saveSettings } = useAccess()
  const { showDone } = useToast()
  const { form, errors, saving, refuse, clearError, save } = useForm<'minutes'>()
  /** What was changed and not saved yet. */
  const [draft, setDraft] = useState<Draft>()
  const { pinFree } = data
  // PIN login and that mode can't be on together.
  if (pinFree && draft) setDraft(undefined)
  const text = es.settings
  const { requirePin, idleLock, minutes } = draft ?? {
    requirePin: data.requirePin,
    idleLock: data.idleLockMinutes !== null,
    minutes: String(data.idleLockMinutes ?? DEFAULT_MINUTES),
  }

  function set(changes: Partial<Draft>) {
    setDraft({ requirePin, idleLock, minutes, ...changes })
    clearError('minutes')
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    // Without PIN login the lock can't be edited, so it stays as it was saved.
    let idleLockMinutes = data.idleLockMinutes
    if (requirePin) {
      idleLockMinutes = idleLock ? Number(minutes) : null
      if (idleLock && !validMinutes(minutes)) return refuse({ minutes: text.idleMinutesInvalid })
    }
    void save(
      async () => {
        await saveSettings({ requirePin, idleLockMinutes })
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
      aria-labelledby="pin-settings-title"
      className="space-y-6"
      onSubmit={submit}
    >
      <div className="space-y-4">
        <h3 id="pin-settings-title" className="text-lg font-bold">
          {text.pinTitle}
        </h3>
        {pinFree && <p className="measure">{text.pinFree.pinSettings}</p>}
      </div>
      <SwitchField
        label={text.requirePin}
        hint={text.requirePinHint}
        checked={requirePin}
        disabled={pinFree}
        onChange={(next) => set({ requirePin: next })}
      />
      <div className="space-y-3">
        <SwitchField
          label={text.idleLock}
          hint={text.idleLockHint}
          checked={requirePin && idleLock}
          disabled={!requirePin}
          onChange={(next) => set({ idleLock: next })}
        />
        {requirePin && idleLock && (
          <MinutesField
            id="idle-minutes"
            label={text.idleMinutes}
            error={errors.minutes}
            value={minutes}
            onChange={(next) => set({ minutes: next })}
          />
        )}
      </div>
      {errors.form && <FieldError>{errors.form}</FieldError>}
      <Button type="submit" disabled={saving || pinFree} aria-busy={saving}>
        {es.common.save}
      </Button>
    </form>
  )
}

function RecoveryCode() {
  const { newRecoveryCode } = useAccess()
  const [confirming, setConfirming] = useState(false)
  const text = es.settings
  return (
    <section className="space-y-4" aria-labelledby="recovery-code-title">
      <h3 id="recovery-code-title" className="text-lg font-bold">
        {text.codeTitle}
      </h3>
      <p className="measure">{text.codeText}</p>
      <Button variant="outline" onClick={() => setConfirming(true)}>
        {text.newCode}
      </Button>
      {confirming && (
        <ConfirmDialog
          title={text.confirmTitle}
          action={text.newCode}
          onConfirm={newRecoveryCode}
          onClose={() => setConfirming(false)}
        >
          <p>{text.confirmText}</p>
        </ConfirmDialog>
      )}
    </section>
  )
}
