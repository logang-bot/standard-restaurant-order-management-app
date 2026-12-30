import { UserRoundIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { EmptyState } from '@/components/manage/parts'
import { MenuLoadFailed } from '@/components/menu/parts'
import { Button } from '@/components/ui/button'
import { useMenu, type MenuItem } from '@/lib/menu'
import { es } from '@/strings/es'
import { CategoryPills } from './CategoryPills'
import { OrderHint } from './OrderHint'
import { TileGrid } from './TileGrid'
import type { MenuView } from './useMenuView'

/** The dishes to choose from: a category, or what was searched. */
export function MenuArea({
  view,
  orderInView,
  onAdd,
  onMark,
  onUseAsCustomer,
}: {
  view: MenuView
  /** It takes some of the space of the dishes, and says itself how to go on. */
  orderInView: boolean
  onAdd: (item: MenuItem) => void
  /** Sold out, or available again. */
  onMark: (item: MenuItem) => void
  /** What was searched is a name. */
  onUseAsCustomer: () => void
}) {
  const { menu, failed } = useMenu()
  const { pills, pill, dishes, searching } = view
  if (failed) {
    return (
      <div className="flex-1">
        <MenuLoadFailed />
      </div>
    )
  }
  return (
    <>
      <CategoryPills
        pills={pills}
        selected={searching ? undefined : pill?.id}
        query={view.query}
        field={view.field}
        onSelect={view.choose}
        onQuery={view.search}
      />
      {menu && dishes.length === 0 ? (
        <NoDishes query={searching ? view.query.trim() : undefined}>
          <Button variant="outline" className="h-auto min-h-10 whitespace-normal" onClick={onUseAsCustomer}>
            <UserRoundIcon aria-hidden="true" />
            <span className="min-w-0 wrap-anywhere">{es.orders.useAsCustomer(view.query.trim())}</span>
          </Button>
        </NoDishes>
      ) : (
        <>
          {menu && !orderInView && <OrderHint />}
          <TileGrid
            // Other tiles for another category, so they settle in.
            key={searching ? 'search' : pill?.id}
            dishes={dishes}
            orderInView={orderInView}
            onAdd={onAdd}
            onMark={onMark}
          />
        </>
      )}
    </>
  )
}

/** In place of the tiles. `children` is what else can be done with a search. */
function NoDishes({ query, children }: { query: string | undefined; children: ReactNode }) {
  const text = es.orders
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      {query === undefined ? (
        <EmptyState title={text.noDishes} hint={text.noDishesHint} />
      ) : (
        <EmptyState title={text.noMatch(query)} hint={text.noMatchHint}>
          {children}
        </EmptyState>
      )}
    </div>
  )
}
