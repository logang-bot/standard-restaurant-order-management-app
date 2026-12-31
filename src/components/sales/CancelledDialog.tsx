import { useEffect, useEffectEvent, useState } from 'react'
import { LoadFailed } from '@/components/manage/parts'
import { CELL, HEAD } from '@/components/manage/table'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { FieldError } from '@/components/ui/form'
import { useFocusReturn } from '@/components/ui/form-dialog'
import { useCancelledOrders, type CancelledOrder } from '@/lib/cancelledOrders'
import { formatShortDate, localDate } from '@/lib/dates'
import type { Days } from '@/lib/sales'
import { daysText } from '@/lib/salesText'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { INNER_TABLE } from './parts'

const text = es.sales.cancelledList
const TOP = cn(CELL, 'align-top')

/** The cancelled orders of the days in view, 50 at a time. Only the list scrolls. It
 *  opens once they are here, or its size would change while it grows. */
export function CancelledDialog({ days, total, onRefused, onClose }: {
  days: Days
  /** How many there are. */
  total: string
  onRefused: () => void
  onClose: () => void
}) {
  const { orders, more, failed, retry, loadMore, moreFailed, refusal } = useCancelledOrders(days)
  const giveFocusBack = useFocusReturn()
  const refused = useEffectEvent(onRefused)
  useEffect(() => {
    if (refusal === 'pin_required') refused()
  }, [refusal])
  if (!orders && !failed) return null
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[94vh] flex-col gap-0 p-0 sm:max-w-xl"
        onCloseAutoFocus={giveFocusBack}
      >
        <DialogTitle className="mx-6 pt-6">{text.title}</DialogTitle>
        <DialogDescription className="mx-6 pt-1 pb-3">{text.of(daysText(days), total)}</DialogDescription>
        <div className="min-h-0 space-y-3 overflow-y-auto px-6 pb-4">
          {failed && <LoadFailed text={text.loadFailed} onRetry={retry} />}
          {orders && <OrderTable orders={orders} />}
          {moreFailed && <FieldError>{text.moreFailed}</FieldError>}
          {more && <MoreButton onClick={loadMore} />}
        </div>
        <div className="border-t px-6 py-4">
          <Button variant="outline" className="h-11 w-full" onClick={onClose}>
            {es.common.close}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function OrderTable({ orders }: { orders: CancelledOrder[] }) {
  return (
    <table className={INNER_TABLE} aria-label={text.title}>
      <thead>
        <tr>
          <th className={HEAD}>{text.order}</th>
          <th className={cn(HEAD, 'w-full')}>{text.customer}</th>
          <th className={HEAD}>{text.by}</th>
        </tr>
      </thead>
      <tbody>
        {orders.map((order) => (
          <tr key={order.id}>
            <td className={cn(TOP, 'whitespace-nowrap tabular-nums')}>
              <p className="font-medium">{es.orders.today.number(order.number)}</p>
              <p className="text-muted-foreground">{formatShortDate(localDate(order.businessDay))}</p>
            </td>
            <td className={cn(TOP, 'wrap-anywhere')}>
              <p className="font-medium">{order.customerName}</p>
              <p className="text-muted-foreground">{order.reason ?? es.orders.today.undone}</p>
            </td>
            <td className={cn(TOP, 'min-w-24 wrap-break-word')}>{order.cancelledBy}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function MoreButton({ onClick }: { onClick: () => Promise<void> }) {
  const [isBusy, setIsBusy] = useState(false)
  async function click() {
    if (isBusy) return
    setIsBusy(true)
    await onClick()
    setIsBusy(false)
  }
  return (
    <div className="flex justify-center">
      <Button variant="outline" aria-busy={isBusy} onClick={() => void click()}>
        {isBusy ? es.sales.loading : text.more}
      </Button>
    </div>
  )
}
