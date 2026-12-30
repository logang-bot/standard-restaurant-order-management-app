import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { NoticeArea } from '@/components/notices/NoticeArea'
import { useSecondClick } from '@/components/notices/useSecondClick'
import { useToast } from '@/components/ui/toast'
import { MAX_CUSTOMER_NAME, addProblem, editOf } from '@/lib/draft'
import { useMenu, type MenuItem } from '@/lib/menu'
import { es } from '@/strings/es'
import { useDraft } from './DraftProvider'
import { Glide } from './Glide'
import { MenuArea } from './MenuArea'
import { OrderArea } from './OrderArea'
import { OrderBar } from './OrderBar'
import { OrderDialogs, type Asked } from './OrderDialogs'
import { TodaysOrders } from './TodaysOrders'
import { useMenuView } from './useMenuView'
import { useMoves } from './useMoves'
import { useOrderInView } from './useOrderInView'
import { useQueueView } from './useQueueView'
import { useRegister } from './useRegister'
import { useSameSpot } from './useSameSpot'
import { useTypeToFind } from './useTypeToFind'
import { useUndoNotices } from './useUndoNotices'

/** Where orders are made and corrected: the menu and today's orders, and the
 *  order between them while there is one. */
export function OrderView() {
  const { menu } = useMenu()
  const { draft, conflict, saving, dispatch } = useDraft()
  const { showError } = useToast()
  const nameField = useRef<HTMLInputElement>(null)
  const [asked, setAsked] = useState<Asked>()
  const menuView = useMenuView(menu, draft.lines)
  const queueView = useQueueView()
  const moves = useMoves(queueView)
  const register = useRegister({ nameField, menuView, queueView })
  const { notices, clear, discard } = useUndoNotices({ moves, queueView, register })
  const { inView, nameFocus } = useOrderInView()
  const willAppearFor = useSameSpot({ inView, onAgain: add })

  useTypeToFind(menuView.field, {
    startsAgain: menuView.startsAgain,
    onEscape: () => {
      menuView.search('')
      const field = menuView.field.current
      // Outside a field, for example after moving an order that was found, it
      // leaves both searches.
      if (document.activeElement === field) field?.blur()
      else queueView.find('')
    },
  })
  useSecondClick()

  function add(item: MenuItem) {
    if (saving || conflict) return
    if (addProblem(draft, item.id) === 'lines') return showError(es.orders.bar.tooManyLines)
    if (!inView) willAppearFor(item)
    dispatch({ type: 'add', itemId: item.id })
    if (menuView.query) menuView.markUsed()
  }

  function searchToCustomer() {
    const customerName = menuView.query.trim().slice(0, MAX_CUSTOMER_NAME)
    // The field takes no focus until the order is in view.
    flushSync(() => dispatch({ type: 'name', customerName }))
    menuView.search('')
    nameField.current?.focus({ preventScroll: true })
  }

  return (
    <main className="order-view min-h-0 flex-1">
      <Glide
        roomTakenBy={inView}
        className="relative flex min-h-0 min-w-0 flex-col gap-4 px-6 py-4 [grid-area:menu] short:gap-2 short:px-4 short:py-2"
      >
        <MenuArea
          view={menuView}
          orderInView={inView}
          onAdd={add}
          onMark={(item) => setAsked({ for: 'mark', item })}
          onUseAsCustomer={searchToCustomer}
        />
        <div className="absolute inset-x-6 bottom-4 short:bottom-2">
          <NoticeArea notices={notices} />
        </div>
      </Glide>
      <OrderArea inView={inView}>
        <OrderBar
          nameField={nameField}
          nameFocus={nameFocus}
          nameMissing={register.nameMissing}
          onSubmit={() => void register.submit()}
          onClear={clear}
          onDiscard={discard}
        />
      </OrderArea>
      <TodaysOrders
        query={queueView.query}
        search={queueView.search}
        highlighted={queueView.highlighted}
        moves={moves}
        onQuery={queueView.find}
        onEdit={(order) => dispatch({ type: 'open', draft: editOf(order) })}
        onTicket={(order) => setAsked({ for: 'ticket', order })}
        onCancel={(order) => setAsked({ for: 'cancel', order })}
      />
      <OrderDialogs
        asked={asked}
        register={register}
        queueView={queueView}
        onClose={() => setAsked(undefined)}
      />
    </main>
  )
}
