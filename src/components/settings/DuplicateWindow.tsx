import { useState, type FormEvent } from 'react'
import { LoadFailed } from '@/components/manage/parts'
import { Button } from '@/components/ui/button'
import { FieldError, useForm } from '@/components/ui/form'
import { useToast } from '@/components/ui/toast'
import { useOrders } from '@/lib/orders'
import { es } from '@/strings/es'
import { MinutesField, validMinutes } from './MinutesField'

/** For how long an order counts for the duplicate warning. */
export function DuplicateWindow() {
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
        <h3 id="duplicates-title" className="text-section">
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
