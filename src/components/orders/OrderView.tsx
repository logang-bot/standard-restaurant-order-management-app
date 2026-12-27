import { UserRoundIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { EmptyState, useHighlight } from '@/components/manage/parts'
import { MenuLoadFailed } from '@/components/menu/parts'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { ApiError, errorText } from '@/lib/api'
import { MAX_CUSTOMER_NAME, addProblem, editOf, newDraft, type Draft } from '@/lib/draft'
import { useMenu, type Menu, type MenuItem } from '@/lib/menu'
import { useOrders, type Order } from '@/lib/orders'
import { searchKey } from '@/lib/text'
import { es } from '@/strings/es'
import { CategoryPills, type PillData, type PillId } from './CategoryPills'
import { useDraft, type Match } from './DraftProvider'
import { DuplicateDialog } from './DuplicateDialog'
import { NoticeArea, UNDO_MS, type UndoNotice } from './NoticeArea'
import { OrderBar } from './OrderBar'
import { SoldOutDialog } from './SoldOutDialog'
import { TileGrid, type Dish } from './TileGrid'
import { ORDER_ROW, TodaysOrders } from './TodaysOrders'
import { useOffer } from './useOffer'
import { useSecondClick } from './useSecondClick'
import { useTypeToFind } from './useTypeToFind'

/** For how long the backend undoes a registration (backend/src/orders.rs). */
const UNDO_LIMIT_MS = 30_000
/** The refusals that asking again doesn't change. */
const CAN_NOT_UNDO = ['order_undo_expired', 'order_not_editable', 'order_not_found']

/** Until when to offer the undo of a registration, from now. */
const undoUntil = (order: Order) =>
  Math.min(Date.now() + UNDO_MS, new Date(order.createdAt).getTime() + UNDO_LIMIT_MS)

/** Says that an order set aside is in the bar again. */
const backText = ({ editing, customerName }: Draft) =>
  editing ? es.orders.bar.backEditing(editing.number) : es.orders.bar.back(customerName.trim())

/** *Populares*, and each visible category with something to order. */
function pillsOf(menu: Menu): PillData[] {
  const categories = menu.categories
    .filter((category) => category.active)
    .map((category): PillData => ({
      id: category.id,
      name: category.name,
      color: category.color,
      dishes: menu.items.filter((item) => item.active && item.categoryId === category.id),
    }))
    .filter((pill) => pill.dishes.length > 0)
  const popular = categories.flatMap((pill) => pill.dishes).filter((item) => item.popular)
  if (popular.length === 0) return categories
  return [{ id: 'popular', name: es.orders.popular, dishes: popular }, ...categories]
}

/** Where orders are made and corrected: the menu, the order bar and today's
 *  orders, all in view. */
export function OrderView() {
  const { menu, failed } = useMenu()
  const orders = useOrders()
  const { draft, next, conflict, saving, undoing, dispatch, send, undo } = useDraft()
  const { showDone, showError, clear } = useToast()

  const [selected, setSelected] = useState<PillId>('popular')
  const [query, setQuery] = useState('')
  const searchField = useRef<HTMLInputElement>(null)
  /** A dish was added from the search, or the order was sent, so the next
   *  character is another one. */
  const searchUsed = useRef(false)

  const nameField = useRef<HTMLInputElement>(null)
  /** The draft that someone tried to save without a name. */
  const [nameMissing, setNameMissing] = useState<string>()
  const [marking, setMarking] = useState<MenuItem>()
  const [duplicate, setDuplicate] = useState<{ order: Order; match: Match }>()
  const [registered, setRegistered] = useOffer<Order>()
  const [cleared, setCleared] = useOffer<Draft>()
  const [highlighted, highlight] = useHighlight(ORDER_ROW)
  /** What had the focus when the order was sent. */
  const sentFrom = useRef<Element>(null)
  /** Goes up with each refusal, to give the focus back once for each. */
  const [refusals, setRefusals] = useState(0)

  // An answer can arrive when this view isn't there any more.
  const here = useRef(false)
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
    }
  }, [])

  const pills = menu ? pillsOf(menu) : []
  const pill = pills.find((pill) => pill.id === selected) ?? pills[0]
  // The selected category went away, and doesn't come back by itself.
  if (pill && pill.id !== selected && selected !== 'popular') setSelected(pill.id)

  const searching = searchKey(query)
  const found = searching
    ? pills
        .filter((pill) => pill.id !== 'popular')
        .flatMap((pill) => pill.dishes)
        .filter((item) => searchKey(item.name).includes(searching))
    : (pill?.dishes ?? [])
  const showCategory = !!searching || pill?.id === 'popular'
  const dishes = found.map((item): Dish => {
    const category = pills.find((pill) => pill.id === item.categoryId)!
    return {
      item,
      color: category.color!,
      category: showCategory ? category.name : undefined,
      quantity: draft.lines.find((line) => line.itemId === item.id)?.quantity ?? 0,
    }
  })

  function search(next: string) {
    searchUsed.current = false
    setQuery(next)
  }

  useTypeToFind(searchField, {
    startsAgain: () => searchUsed.current && query !== '',
    onEscape: () => {
      search('')
      if (document.activeElement === searchField.current) searchField.current?.blur()
    },
  })

  useSecondClick()

  function add(item: MenuItem) {
    if (saving || conflict) return
    if (addProblem(draft, item.id) === 'lines') return showError(es.orders.bar.tooManyLines)
    dispatch({ type: 'add', itemId: item.id })
    if (query) searchUsed.current = true
  }

  function searchToCustomer() {
    dispatch({ type: 'name', customerName: query.trim().slice(0, MAX_CUSTOMER_NAME) })
    search('')
    nameField.current?.focus()
  }

  const returnFocus = () => {
    if (sentFrom.current instanceof HTMLElement) sentFrom.current.focus()
  }
  // Once the bar is shown again as it was: it takes no focus while it is inert.
  useEffect(() => {
    if (refusals > 0) returnFocus()
  }, [refusals])

  /** Says what was done, and which order comes back, if any. */
  function finished(done?: string) {
    const said = [done, next && backText(next)].filter(Boolean)
    if (said.length > 0) showDone(said.join('. '))
  }

  async function submit(confirmed?: Order) {
    if (!draft.customerName.trim()) {
      // Without the spaces, so the field can say what is missing.
      dispatch({ type: 'name', customerName: '' })
      setNameMissing(draft.key)
      nameField.current?.focus()
      return
    }
    if (!confirmed) sentFrom.current = document.activeElement
    clear()
    // What is typed next is for the next customer.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    searchUsed.current = true
    const outcome = await send(confirmed)
    if (!outcome) return
    const text = es.orders.bar
    switch (outcome.kind) {
      case 'registered': {
        const { order } = outcome
        const until = undoUntil(order)
        // An earlier try can have saved it long ago.
        if (!here.current || until <= Date.now()) {
          finished(text.registered(order.number, order.customerName))
        } else {
          setRegistered({ value: order, until })
          finished()
        }
        // Unless they are already for the next customer.
        setQuery((current) => (current === query ? '' : current))
        setSelected((current) => (current === selected ? 'popular' : current))
        highlight(order.id)
        return
      }
      case 'edited':
        finished(text.saved(outcome.order.number))
        highlight(outcome.order.id)
        return
      case 'duplicate':
        setDuplicate(outcome)
        return
      case 'alreadySaved':
        showError(text.alreadySaved(outcome.order.number))
        return
      case 'refused':
        if (outcome.text) showError(outcome.text)
        setRefusals((n) => n + 1)
    }
  }

  async function undoRegistration(order: Order) {
    clear()
    try {
      if (!(await undo(order))) return
      setRegistered(undefined)
      showDone(es.orders.bar.undone(order.number))
    } catch (err) {
      const unreachable = err instanceof ApiError && err.code === 'network'
      showError(unreachable ? es.orders.bar.notUndone(order.number) : errorText(err))
      const final = err instanceof ApiError && CAN_NOT_UNDO.includes(err.code)
      setRegistered(final ? undefined : { value: order, until: undoUntil(order) })
    }
  }

  // Only while it is as it was registered, and nobody is changing it. If it is
  // already undone, that answer was lost: asking again brings the dishes back.
  const offered = registered?.value
  const now = offered && (orders.list?.orders.find((order) => order.id === offered.id) ?? offered)
  const isAsRegistered = now?.status === 'new' && now.version === 1
  const canUndo = (isAsRegistered || now?.undone) && draft.editing?.id !== now.id
  const notices: UndoNotice[] = []
  if (cleared) {
    notices.push({
      id: cleared.value.key,
      until: cleared.until,
      text: es.orders.bar.cleared,
      action: es.orders.bar.undoClear,
      disabled: saving,
      onAction: () => {
        dispatch({ type: 'open', draft: cleared.value })
        setCleared(undefined)
      },
    })
  }
  if (registered && canUndo) {
    const { value: order, until } = registered
    notices.push({
      id: order.id,
      until,
      text: es.orders.bar.registered(order.number, order.customerName),
      action: es.orders.bar.undo,
      disabled: saving || undoing,
      onAction: () => void undoRegistration(order),
    })
  }

  return (
    <main className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col gap-4 px-6 py-4 short:gap-2 short:px-4 short:py-2">
        {failed ? (
          <div className="flex-1">
            <MenuLoadFailed />
          </div>
        ) : (
          <>
            <CategoryPills
              pills={pills}
              selected={searching ? undefined : pill?.id}
              query={query}
              field={searchField}
              onSelect={(id) => {
                search('')
                setSelected(id)
              }}
              onQuery={search}
            />
            {menu && dishes.length === 0 ? (
              <div className="min-h-0 flex-1 overflow-y-auto">
                {searching ? (
                  <EmptyState title={es.orders.noMatch(query.trim())} hint={es.orders.noMatchHint}>
                    <Button variant="outline" className="h-auto min-h-10 whitespace-normal" onClick={searchToCustomer}>
                      <UserRoundIcon aria-hidden="true" />
                      <span className="min-w-0 wrap-anywhere">{es.orders.useAsCustomer(query.trim())}</span>
                    </Button>
                  </EmptyState>
                ) : (
                  <EmptyState title={es.orders.noDishes} hint={es.orders.noDishesHint} />
                )}
              </div>
            ) : (
              <TileGrid
                // Other tiles for another category, so they settle in.
                key={searching ? 'search' : pill?.id}
                dishes={dishes}
                onAdd={add}
                onMark={setMarking}
              />
            )}
          </>
        )}
        <div className="relative shrink-0">
          <NoticeArea notices={notices} />
          <OrderBar
            nameField={nameField}
            nameMissing={nameMissing === draft.key && draft.customerName === ''}
            onSubmit={() => void submit()}
            onClear={() => {
              setCleared({ value: draft, until: Date.now() + UNDO_MS })
              dispatch({ type: 'finish', key: draft.key, next: newDraft() })
              finished()
            }}
            onDiscard={() => {
              dispatch({ type: 'finish', key: draft.key, next: newDraft() })
              finished()
            }}
          />
        </div>
      </div>
      <TodaysOrders
        highlighted={highlighted}
        onEdit={(order) => dispatch({ type: 'open', draft: editOf(order) })}
      />
      {marking && <SoldOutDialog item={marking} onClose={() => setMarking(undefined)} />}
      {duplicate && (
        <DuplicateDialog
          {...duplicate}
          returnFocus={returnFocus}
          onShow={() => {
            setDuplicate(undefined)
            highlight(duplicate.order.id)
          }}
          onRegister={() => {
            setDuplicate(undefined)
            void submit(duplicate.order)
          }}
          onClose={() => setDuplicate(undefined)}
        />
      )}
    </main>
  )
}
