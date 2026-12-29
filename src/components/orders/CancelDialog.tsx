import { BanIcon } from 'lucide-react'
import { useState } from 'react'
import { TextField, useForm } from '@/components/ui/form'
import { FormDialog } from '@/components/ui/form-dialog'
import { isCode } from '@/lib/access'
import { orderLabel, type Order } from '@/lib/orders'
import { searchKey } from '@/lib/text'
import { es } from '@/strings/es'
import { moreButtonOf } from './MoreMenu'
import { OrderCard } from './OrderCard'
import { Suggestions } from './Suggestions'

/** The backend checks the same limit (backend/src/orders.rs). */
const MAX_REASON = 80

/** Asks why an order is cancelled, which can't be undone. */
export function CancelDialog({
  order,
  today,
  onCancel,
  onClose,
}: {
  order: Order
  /** The business day. */
  today: string | undefined
  /** Cancels it. The dialog stays open, and says why, if it throws. */
  onCancel: (reason: string) => Promise<void>
  onClose: () => void
}) {
  const { form, errors, saving, refuse, clearError, save } = useForm<'reason'>()
  const [reason, setReason] = useState('')
  const [now] = useState(() => new Date())
  const text = es.orders.cancel
  const label = orderLabel(order, today, now)

  function write(next: string) {
    setReason(next)
    clearError('reason')
  }

  function submit() {
    const trimmed = reason.trim()
    if (!trimmed) return refuse({ reason: text.reasonMissing })
    void save(
      async () => {
        try {
          await onCancel(trimmed)
        } catch (err) {
          if (!isCode(err, 'network')) throw err
          return refuse({ form: text.notSent(label) })
        }
        onClose()
      },
      () => undefined,
    )
  }

  const isOn = (suggestion: string) => searchKey(reason) === searchKey(suggestion)
  return (
    <FormDialog
      title={text.title(label)}
      submitLabel={text.confirm}
      submitIcon={<BanIcon aria-hidden="true" />}
      closeLabel={text.back}
      danger
      form={form}
      saving={saving}
      error={errors.form}
      returnFocus={() => moreButtonOf(order)}
      onSubmit={submit}
      onClose={onClose}
    >
      <p className="text-center text-pretty">{text.text}</p>
      <div className="space-y-3">
        <TextField
          id="cancel-reason"
          label={text.reason}
          maxLength={MAX_REASON}
          placeholder={text.reasonPlaceholder}
          error={errors.reason}
          value={reason}
          onChange={(event) => write(event.target.value)}
        />
        <Suggestions
          texts={text.reasons}
          isOn={isOn}
          onPick={(suggestion) => write(isOn(suggestion) ? '' : suggestion)}
        />
      </div>
      {/* Last, because it can be long. */}
      <OrderCard order={order} now={now} today={today} />
    </FormDialog>
  )
}
