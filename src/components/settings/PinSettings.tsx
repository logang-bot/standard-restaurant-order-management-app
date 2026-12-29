import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { FieldError, SwitchField, useForm } from '@/components/ui/form'
import { useToast } from '@/components/ui/toast'
import { useAccess, type AccessData } from '@/lib/access'
import { es } from '@/strings/es'
import { MinutesField, validMinutes } from './MinutesField'

const DEFAULT_MINUTES = 10

interface Draft {
  requirePin: boolean
  idleLock: boolean
  minutes: string
}

/** PIN login and the lock after some minutes without use. */
export function PinSettings({ data }: { data: AccessData }) {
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
        <h3 id="pin-settings-title" className="text-section">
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
