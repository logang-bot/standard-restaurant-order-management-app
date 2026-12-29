import { useState, type RefObject } from 'react'
import { useHere } from '@/components/notices/useHere'
import { useToast } from '@/components/ui/toast'
import type { Order } from '@/lib/orders'
import { es } from '@/strings/es'
import { useDraft, type Match, type Outcome } from './DraftProvider'
import type { MenuView } from './useMenuView'
import type { QueueView } from './useQueueView'
import { useSayDone } from './useSayDone'
import { useSentFrom } from './useSentFrom'
import { useUndoRegistration } from './useUndoRegistration'

/** An order that looks like the one in the bar, and why. */
export interface Lookalike {
  order: Order
  match: Match
}

export type Register = ReturnType<typeof useRegister>

/** Sends the order in the bar, and says and shows what came of it. */
export function useRegister({
  nameField,
  menuView,
  queueView,
}: {
  nameField: RefObject<HTMLInputElement | null>
  menuView: MenuView
  queueView: QueueView
}) {
  const { draft, dispatch, send } = useDraft()
  const { showError, clear } = useToast()
  const sayDone = useSayDone()
  // An answer can arrive when the view isn't there any more.
  const here = useHere()
  const sentFrom = useSentFrom()
  const undoing = useUndoRegistration()
  /** The draft that someone tried to save without a name. */
  const [nameless, setNameless] = useState<string>()
  const [duplicate, setDuplicate] = useState<Lookalike>()
  const text = es.orders.bar

  function askForName() {
    // Without the spaces, so the field can say what is missing.
    dispatch({ type: 'name', customerName: '' })
    setNameless(draft.key)
    nameField.current?.focus()
  }

  function wasRegistered(order: Order, backToStart: () => void) {
    const canUndo = here.current && undoing.offer(order)
    sayDone(canUndo ? undefined : text.registered(order.number, order.customerName))
    // Unless they are already for the next customer.
    backToStart()
    queueView.find('')
    queueView.highlight(order.id)
  }

  function wasEdited(order: Order) {
    sayDone(text.saved(order.number))
    queueView.highlight(order.id)
  }

  function wasRefused(why?: string) {
    if (why) showError(why)
    sentFrom.returnAfterRefusal()
  }

  function show(outcome: Outcome, backToStart: () => void) {
    switch (outcome.kind) {
      case 'registered':
        return wasRegistered(outcome.order, backToStart)
      case 'edited':
        return wasEdited(outcome.order)
      case 'duplicate':
        return setDuplicate(outcome)
      case 'alreadySaved':
        return showError(text.alreadySaved(outcome.order.number))
      case 'refused':
        return wasRefused(outcome.text)
    }
  }

  async function submit(confirmed?: Order) {
    if (!draft.customerName.trim()) return askForName()
    if (!confirmed) sentFrom.remember()
    clear()
    // What is typed next is for the next customer.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    menuView.markUsed()
    const backToStart = menuView.backToStart()
    const outcome = await send(confirmed)
    if (outcome) show(outcome, backToStart)
  }

  return {
    ...undoing,
    submit,
    nameMissing: nameless === draft.key && draft.customerName === '',
    duplicate,
    closeDuplicate: () => setDuplicate(undefined),
    returnFocus: sentFrom.returnFocus,
  }
}
