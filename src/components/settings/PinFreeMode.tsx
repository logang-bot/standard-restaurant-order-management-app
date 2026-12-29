import { useId, useState, type FormEvent } from 'react'
import { Tag } from '@/components/manage/parts'
import { Button } from '@/components/ui/button'
import { FieldError, useForm } from '@/components/ui/form'
import { useToast } from '@/components/ui/toast'
import { useAccess, type AccessData } from '@/lib/access'
import { es } from '@/strings/es'
import { ConfirmDialog } from './ConfirmDialog'
import { MinutesField, validMinutes } from './MinutesField'

/** *Modo sin PIN*. Buttons and not a switch: next to a *Guardar*, a switch
 *  would look as if it waits for it. */
export function PinFreeMode({ data }: { data: AccessData }) {
  const { savePinFree } = useAccess()
  const { showDone } = useToast()
  /** The open dialog, as it was when it opened: what it says must not change
   *  under the PIN pad once the mode has. */
  const [asking, setAsking] = useState<{ on: boolean; pinLogin: boolean }>()
  const text = es.settings.pinFree
  const { pinFree } = data

  return (
    <section className="space-y-6" aria-labelledby="pin-free-title">
      <div className="space-y-4">
        <div className="flex items-center">
          <h3 id="pin-free-title" className="text-section">
            {text.title}
          </h3>
          {/* Not in the title, which names the section and the form. */}
          {pinFree && <Tag warning>{text.on}</Tag>}
        </div>
        <p className="measure">{pinFree ? text.isOn : text.isOff}</p>
        <Button
          variant="outline"
          onClick={() => setAsking({ on: !pinFree, pinLogin: data.requirePin })}
        >
          {pinFree ? text.turnOff : text.turnOn}
        </Button>
      </div>
      {pinFree && <HideMinutes data={data} />}
      {asking && (
        <ConfirmDialog
          title={asking.on ? text.onTitle : text.offTitle}
          action={asking.on ? text.turnOn : text.turnOff}
          onConfirm={async () => {
            await savePinFree(asking.on, data.hideAfterMinutes)
            showDone(asking.on ? text.turnedOn : text.turnedOff)
          }}
          onClose={() => setAsking(undefined)}
        >
          {asking.on ? (
            <div className="space-y-3 text-left">
              <List title={text.onAnyone} items={text.onAnyoneList} />
              <List title={text.onStillNeeded} items={text.onStillNeededList} />
              <p>{text.onHides(data.hideAfterMinutes)}</p>
              {asking.pinLogin && <p>{text.onPinLogin}</p>}
            </div>
          ) : (
            <>
              <p>{text.offManage}</p>
              <p>{text.offNames}</p>
            </>
          )}
        </ConfirmDialog>
      )}
    </section>
  )
}

function List({ title, items }: { title: string; items: readonly string[] }) {
  const id = useId()
  return (
    <div className="space-y-1">
      <p id={id} className="font-medium">
        {title}
      </p>
      <ul aria-labelledby={id} className="list-disc space-y-1 pl-6">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  )
}

function HideMinutes({ data }: { data: AccessData }) {
  const { savePinFree } = useAccess()
  const { showDone } = useToast()
  const { form, errors, saving, refuse, clearError, save } = useForm<'minutes'>()
  /** What was typed and not saved yet. */
  const [draft, setDraft] = useState<string>()
  const minutes = draft ?? String(data.hideAfterMinutes)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!validMinutes(minutes)) return refuse({ minutes: es.settings.idleMinutesInvalid })
    void save(
      async () => {
        await savePinFree(true, Number(minutes))
        setDraft(undefined)
        showDone(es.settings.saved)
      },
      () => undefined,
    )
  }

  return (
    <form
      ref={form}
      noValidate
      aria-labelledby="pin-free-title"
      className="space-y-6"
      onSubmit={submit}
    >
      <MinutesField
        id="hide-minutes"
        label={es.settings.pinFree.minutes}
        error={errors.minutes}
        value={minutes}
        onChange={(value) => {
          setDraft(value)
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
