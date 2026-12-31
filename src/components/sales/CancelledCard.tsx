import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Cancelled, Days } from '@/lib/sales'
import { formatCount } from '@/lib/salesText'
import { es } from '@/strings/es'
import { BarTable, type BarRow } from './BarTable'
import { CancelledDialog } from './CancelledDialog'
import { SalesCard } from './parts'

const text = es.sales
const countText = (n: number) => text.orderCount(n, formatCount(n))

/** How many orders were cancelled, why, and which ones. */
export function CancelledCard({ cancelled, days, onRefused }: {
  cancelled: Cancelled
  days: Days
  /** The backend asked for the PIN again. */
  onRefused: () => void
}) {
  const [listIsOpen, setListIsOpen] = useState(false)
  if (cancelled.orders === 0) {
    return (
      <SalesCard title={text.cancelled}>
        <p className="text-muted-foreground">{text.noneCancelled}</p>
      </SalesCard>
    )
  }
  return (
    <SalesCard title={text.cancelled} aside={<p className="text-muted-foreground">{countText(cancelled.orders)}</p>}>
      <BarTable label={text.reasons} rows={rowsOf(cancelled)} />
      <div className="flex justify-center">
        <Button variant="outline" onClick={() => setListIsOpen(true)}>
          {text.seeCancelled}
        </Button>
      </div>
      {listIsOpen && (
        <CancelledDialog
          key={`${days.from} ${days.to}`}
          days={days}
          total={countText(cancelled.orders)}
          onRefused={onRefused}
          onClose={() => setListIsOpen(false)}
        />
      )}
    </SalesCard>
  )
}

function rowsOf({ orders, reasons, others }: Cancelled): BarRow[] {
  const rowOf = (name: string, count: number) => ({ key: name, name, share: count / orders, numbers: [formatCount(count)] })
  const rows = reasons.map(({ reason, orders }) => ({ ...rowOf(reason ?? es.orders.today.undone, orders), key: reason ?? '' }))
  return others > 0 ? [...rows, { ...rowOf(text.otherReasons, others), key: 'others', isRest: true }] : rows
}

/** With more rows than this, the card is taller than the one of the categories. */
const FEW_REASONS = 5
export const hasManyReasons = ({ reasons }: Cancelled) => reasons.length > FEW_REASONS
