import { SearchIcon, XIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { LoadFailed } from '@/components/manage/parts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MAX_CUSTOMER_NAME } from '@/lib/draft'
import { orderLabel, useOrders, type Order } from '@/lib/orders'
import { isFinished, queueOf } from '@/lib/queue'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { useDraft } from './DraftProvider'
import { MoreMenu } from './MoreMenu'
import { OrderActions } from './OrderActions'
import { OrderCard } from './OrderCard'
import type { Moves } from './useMoves'
import type { OrderSearch } from './useOrderSearch'
import { useSlide } from './useSlide'

const TICK_MS = 30_000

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

/** *Pedidos de hoy*: the queue of what is in progress, and what has just
 *  finished below it. While something is searched, what was found instead. */
export function TodaysOrders({
  query,
  search,
  highlighted,
  moves,
  onQuery,
  onEdit,
  onTicket,
  onCancel,
}: {
  query: string
  search: OrderSearch
  highlighted: number | undefined
  moves: Moves
  onQuery: (query: string) => void
  onEdit: (order: Order) => void
  onTicket: (order: Order) => void
  onCancel: (order: Order) => void
}) {
  const { list, failed, retry } = useOrders()
  const { editing, isEdited, saving } = useDraft()
  const now = useNow()
  /** Only an order that is added while this is in view slides in. */
  const [openedAt] = useState(Date.now)
  /** The ones that did. Moving a card in the page starts its animations again. */
  const [arrived, setArrived] = useState<ReadonlySet<number>>(new Set())
  // The queue stays until the first answer.
  const { results } = search
  const searching = !!results || search.failed
  const isNew = (order: Order) =>
    !searching && new Date(order.createdAt).getTime() > openedAt && !arrived.has(order.id)

  const listRef = useRef<HTMLUListElement>(null)
  useSlide(listRef, searching)
  // Other orders than before start at the first one.
  const scroller = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0
  }, [search.text])

  const text = es.orders.today
  const queue = list && queueOf(list, now)
  const isNext = (order: Order) => !searching && order.id === queue?.next?.id

  const labelOf = (order: Order) => orderLabel(order, list?.businessDay, now)
  /** Its buttons are off while it is being edited: one tap would throw away what
   *  was changed. */
  const menuOf = (order: Order, quiet = false) => (
    <MoreMenu
      order={order}
      label={labelOf(order)}
      disabled={isEdited(order)}
      quiet={quiet}
      onTicket={() => onTicket(order)}
      onCancel={isFinished(order) ? undefined : () => onCancel(order)}
    />
  )

  const row = (order: Order, startsGroup = false) => (
    <li
      key={order.id}
      id={`${ORDER_ROW}-${order.id}`}
      data-status={order.status}
      className={cn('scroll-my-3', startsGroup && 'mt-6', isNew(order) && 'animate-card-in')}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) setArrived((ids) => new Set(ids).add(order.id))
      }}
    >
      <OrderCard
        order={order}
        now={now}
        today={list?.businessDay}
        // "What did I order yesterday?" is a reason to search.
        compact={!searching && isFinished(order)}
        next={isNext(order)}
        highlighted={order.id === highlighted}
        onEdit={order.status === 'new' ? () => onEdit(order) : undefined}
        canEdit={!editing && (saving ? 'later' : true)}
        menu={isFinished(order) ? (small) => menuOf(order, small) : undefined}
      >
        <OrderActions
          order={order}
          label={labelOf(order)}
          next={isNext(order)}
          busy={moves.isBusy(order)}
          disabled={isEdited(order)}
          menu={menuOf(order)}
          onMove={() => moves.move(order)}
        />
      </OrderCard>
    </li>
  )

  // One list, so that the card of an order that finishes is still the same one.
  let rows: ReactNode[] = []
  if (results) {
    rows = results.orders.map((order) => row(order))
  } else if (queue && !searching) {
    rows = queue.active.map((order, i, all) => row(order, i > 0 && order.status !== all[i - 1]!.status))
    if (queue.finished.length > 0) {
      rows.push(
        // A margin and not a padding, so that a copy that fades out is in its place.
        <li key="finished" className={cn(rows.length > 0 && 'mt-8')}>
          <h3 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">{text.finished}</h3>
        </li>,
        ...queue.finished.map((order) => row(order)),
      )
    }
  }

  let message: string | undefined
  if (results) message = results.orders.length === 0 ? text.noMatch(search.text ?? '') : undefined
  else if (queue?.active.length === 0) message = queue.none ? text.empty : text.noneInProgress

  return (
    <section
      // Whatever it shows, it is the same place.
      aria-label={text.title}
      className="flex min-h-0 w-[clamp(21rem,25vw,24rem)] shrink-0 flex-col border-l bg-panel"
    >
      <div className="flex items-baseline justify-between gap-4 px-4 pt-5 pb-2">
        <h2 className="text-xl font-bold">{searching ? text.results : text.title}</h2>
        {queue && !searching && (
          <p className="font-semibold text-muted-foreground">{text.inProgress(queue.active.length)}</p>
        )}
      </div>
      <div className="relative mx-4 mt-1 mb-2">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-3 my-auto size-5 text-muted-foreground"
        />
        <Input
          aria-label={text.find}
          placeholder={text.find}
          maxLength={MAX_CUSTOMER_NAME}
          autoComplete="off"
          spellCheck={false}
          className={cn('pl-10 text-ellipsis', query && 'pr-10', query.trim() && 'border-primary')}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            onQuery('')
            // So that the next letter searches the dishes again.
            event.currentTarget.blur()
          }}
        />
        {query && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={text.leaveSearch}
            title={text.leaveSearch}
            // It goes away with the text, and the focus with it, as with Esc.
            className="absolute inset-y-0 right-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
            onClick={() => onQuery('')}
          >
            <XIcon aria-hidden="true" />
          </Button>
        )}
      </div>
      <div ref={scroller} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pt-3 pb-6 [scrollbar-gutter:stable]">
        <div className="relative">
          {search.failed ? (
            <LoadFailed text={text.searchFailed} onRetry={search.reload} />
          ) : (
            failed && !results && <LoadFailed text={text.loadFailed} onRetry={retry} />
          )}
          {!search.failed && message && <p className="py-6 text-center wrap-anywhere text-muted-foreground">{message}</p>}
          <ul ref={listRef} className="space-y-3">
            {rows}
          </ul>
          {results?.more && <p className="pt-6 text-center text-muted-foreground">{text.more}</p>}
        </div>
      </div>
    </section>
  )
}
