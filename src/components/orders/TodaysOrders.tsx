import { useEffect, useId, useState } from 'react'
import { LoadFailed } from '@/components/manage/parts'
import { useOrders, type Order } from '@/lib/orders'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { useDraft } from './DraftProvider'
import { OrderCard } from './OrderCard'

const TICK_MS = 30_000
const IN_PROGRESS = ['new', 'preparing', 'ready']

/** For bringing an order into view. */
export const ORDER_ROW = 'order'

/** The time, every half minute. One for the whole column. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), TICK_MS)
    return () => clearInterval(timer)
  }, [])
  return now
}

/** *Pedidos de hoy*, the newest first. */
export function TodaysOrders({
  highlighted,
  onEdit,
}: {
  highlighted: number | undefined
  onEdit: (order: Order) => void
}) {
  const { list, failed, retry } = useOrders()
  const { editing, saving } = useDraft()
  const now = useNow()
  /** Only an order that is added while this is in view slides in. */
  const [openedAt] = useState(Date.now)
  const id = useId()
  const text = es.orders.today

  // The backend also lists those of the day before that can still be a
  // duplicate. That ends without any event.
  const orders = list?.orders.filter(
    (order) =>
      order.businessDay === list.businessDay ||
      now.getTime() - new Date(order.createdAt).getTime() < list.duplicateMinutes * 60_000,
  )
  const inProgress = orders?.filter((order) => IN_PROGRESS.includes(order.status)).length

  return (
    <section
      aria-labelledby={id}
      className="flex min-h-0 w-[clamp(21rem,25vw,24rem)] shrink-0 flex-col border-l bg-panel"
    >
      <div className="flex items-baseline justify-between gap-4 px-6 pt-5 pb-2">
        <h2 id={id} className="text-xl font-bold">
          {text.title}
        </h2>
        {inProgress !== undefined && (
          <p className="font-semibold text-muted-foreground">{text.inProgress(inProgress)}</p>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-1 pb-6">
        {failed && <LoadFailed text={text.loadFailed} onRetry={retry} />}
        {orders?.length === 0 && <p className="py-6 text-center text-muted-foreground">{text.empty}</p>}
        <ul className="space-y-3">
          {orders?.map((order) => (
            <li
              key={order.id}
              id={`${ORDER_ROW}-${order.id}`}
              className={cn(
                'grid grid-cols-[minmax(0,1fr)] grid-rows-[1fr]',
                new Date(order.createdAt).getTime() > openedAt && 'animate-card-in',
              )}
            >
              <OrderCard
                order={order}
                now={now}
                today={list?.businessDay}
                highlighted={order.id === highlighted}
                onEdit={order.status === 'new' ? () => onEdit(order) : undefined}
                canEdit={!editing && (saving ? 'later' : true)}
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
