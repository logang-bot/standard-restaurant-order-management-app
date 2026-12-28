import { ConfirmDialog } from '@/components/settings/ConfirmDialog'
import { es } from '@/strings/es'

/** Asks before saving hours that leave reservations out. Nothing cancels them, so
 *  someone has to call those customers. */
export function LeftOutDialog({
  count,
  firstDay,
  onConfirm,
  onClose,
}: {
  count: number
  /** Left out when there is only one day it can be. */
  firstDay?: string
  onConfirm: () => Promise<void>
  onClose: () => void
}) {
  const text = es.reservations.hours
  return (
    <ConfirmDialog title={text.leftOutTitle} action={text.saveAnyway} onConfirm={onConfirm} onClose={onClose} staysOnOutsideClick>
      <p>{text.leftOut(count)}</p>
      {firstDay && <p>{text.firstDay(firstDay)}</p>}
      <p className="font-semibold">{text.leftOutTag(count)}</p>
    </ConfirmDialog>
  )
}
