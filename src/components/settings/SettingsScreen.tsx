import { useState, type FormEvent } from 'react'
import { LoadFailed, ScreenHeading } from '@/components/manage/parts'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldError, SwitchField, TextField, useForm } from '@/components/ui/form'
import { useToast } from '@/components/ui/toast'
import { useAccess, type AccessData } from '@/lib/access'
import { errorText } from '@/lib/api'
import { useRestaurant } from '@/lib/restaurant'
import { es } from '@/strings/es'

/** The backend checks the same range (backend/src/settings.rs). */
const MIN_MINUTES = 1
const MAX_MINUTES = 60
const DEFAULT_MINUTES = 10

interface Draft {
  requirePin: boolean
  idleLock: boolean
  minutes: string
}

/** *Ajustes*: the restaurant's name, PIN login, the idle lock and the recovery code. */
export function SettingsScreen() {
  const { data } = useAccess()
  return (
    <div className="max-w-3xl space-y-12">
      <ScreenHeading title={es.settings.title} />
      <RestaurantName />
      {data && <PinSettings data={data} />}
      {data && <RecoveryCode />}
    </div>
  )
}

function RestaurantName() {
  const { restaurant, failed, retry, saveName } = useRestaurant()
  const { showDone } = useToast()
  const { form, errors, saving, refuse, clearError, save } = useForm<'name'>()
  /** What was typed and not saved yet. */
  const [draft, setDraft] = useState<string>()
  const text = es.restaurant
  const name = draft ?? restaurant?.name ?? ''

  function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return refuse({ name: text.nameMissing })
    void save(
      async () => {
        await saveName(trimmed)
        setDraft(undefined)
        showDone(text.saved)
      },
      () => undefined,
    )
  }

  if (failed) return <LoadFailed text={text.loadFailed} onRetry={retry} />
  if (!restaurant) return null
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

function PinSettings({ data }: { data: AccessData }) {
  const { saveSettings } = useAccess()
  const { showDone } = useToast()
  const { form, errors, saving, refuse, clearError, save } = useForm<'minutes'>()
  /** What was changed and not saved yet. */
  const [draft, setDraft] = useState<Draft>()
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
      const valid =
        !idleLock ||
        (/^\d+$/.test(minutes.trim()) &&
          Number(minutes) >= MIN_MINUTES &&
          Number(minutes) <= MAX_MINUTES)
      if (!valid) return refuse({ minutes: text.idleMinutesInvalid })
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
      <h3 id="pin-settings-title" className="text-lg font-bold">
        {text.pinTitle}
      </h3>
      <SwitchField
        label={text.requirePin}
        hint={text.requirePinHint}
        checked={requirePin}
        onChange={(next) => set({ requirePin: next })}
      />
      <SwitchField
        label={text.idleLock}
        hint={text.idleLockHint}
        checked={requirePin && idleLock}
        disabled={!requirePin}
        onChange={(next) => set({ idleLock: next })}
      />
      {requirePin && idleLock && (
        <TextField
          id="idle-minutes"
          label={text.idleMinutes}
          inputMode="numeric"
          maxLength={4}
          className="w-28 tabular-nums"
          error={errors.minutes}
          value={minutes}
          onChange={(event) => set({ minutes: event.target.value })}
        />
      )}
      {errors.form && <FieldError>{errors.form}</FieldError>}
      <Button type="submit" disabled={saving} aria-busy={saving}>
        {es.common.save}
      </Button>
    </form>
  )
}

function RecoveryCode() {
  const { newRecoveryCode } = useAccess()
  const [confirming, setConfirming] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string>()
  const text = es.settings

  async function generate() {
    setGenerating(true)
    setError(undefined)
    try {
      await newRecoveryCode()
      setConfirming(false)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setGenerating(false)
    }
  }

  return (
    <section className="space-y-4" aria-labelledby="recovery-code-title">
      <h3 id="recovery-code-title" className="text-lg font-bold">
        {text.codeTitle}
      </h3>
      <p className="measure">{text.codeText}</p>
      <Button
        variant="outline"
        onClick={() => {
          setError(undefined)
          setConfirming(true)
        }}
      >
        {text.newCode}
      </Button>
      <Dialog open={confirming} onOpenChange={(open) => !generating && setConfirming(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{text.confirmTitle}</DialogTitle>
            <DialogDescription>{text.confirmText}</DialogDescription>
          </DialogHeader>
          {error && <FieldError>{error}</FieldError>}
          <DialogFooter>
            <Button variant="outline" disabled={generating} onClick={() => setConfirming(false)}>
              {es.common.cancel}
            </Button>
            <Button disabled={generating} aria-busy={generating} onClick={() => void generate()}>
              {text.newCode}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
