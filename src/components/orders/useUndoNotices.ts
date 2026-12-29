import type { UndoNotice } from '@/components/notices/NoticeArea'
import { useOffer } from '@/components/notices/useOffer'
import { newDraft, type Draft } from '@/lib/draft'
import { es } from '@/strings/es'
import { useDraft } from './DraftProvider'
import { MOVE_UNDO_MS, type Moves } from './useMoves'
import type { QueueView } from './useQueueView'
import type { Register } from './useRegister'
import { useSayDone } from './useSayDone'
import { UNDO_MS } from './useUndoRegistration'

/** What takes the order out of the bar without saving it, and what can be undone,
 *  with the one that comes and goes most on top, where it doesn't move the rest. */
export function useUndoNotices({
  moves,
  queueView,
  register,
}: {
  moves: Moves
  queueView: QueueView
  register: Register
}) {
  const { draft, dispatch } = useDraft()
  const sayDone = useSayDone()
  const [cleared, setCleared] = useOffer<Draft>()

  function discard() {
    dispatch({ type: 'finish', key: draft.key, next: newDraft() })
    sayDone()
  }

  function clear() {
    setCleared({ value: draft, until: Date.now() + UNDO_MS })
    discard()
  }

  const notices = [
    moveNotice(moves, queueView),
    useClearedNotice(cleared, () => setCleared(undefined)),
    useRegisteredNotice(register, queueView),
  ]
  return { discard, clear, notices: notices.filter((notice) => notice !== undefined) }
}

/** While the order is as the move left it. */
function moveNotice(moves: Moves, { current, labelOf }: QueueView): UndoNotice | undefined {
  if (!moves.last) return undefined
  const { value: { order }, until } = moves.last
  if (current(order).status !== order.status) return undefined
  return {
    id: `move-${order.id}`,
    duration: MOVE_UNDO_MS,
    until,
    text: es.orders.moves.moved(labelOf(order), order.status),
    action: es.orders.moves.undo,
    disabled: moves.isBusy(order),
    onAction: moves.undo,
  }
}

function useClearedNotice(
  cleared: { value: Draft; until: number } | undefined,
  onUndone: () => void,
): UndoNotice | undefined {
  const { saving, dispatch } = useDraft()
  if (!cleared) return undefined
  return {
    id: cleared.value.key,
    duration: UNDO_MS,
    until: cleared.until,
    text: es.orders.bar.cleared,
    action: es.orders.bar.undoClear,
    disabled: saving,
    onAction() {
      dispatch({ type: 'open', draft: cleared.value })
      onUndone()
    },
  }
}

/** Only while it is as it was registered, and nobody is changing it. If it is
 *  already undone, that answer was lost: asking again brings the dishes back. */
function useRegisteredNotice(
  { registered, undoRegistration }: Register,
  { current }: QueueView,
): UndoNotice | undefined {
  const { draft, saving, undoing } = useDraft()
  if (!registered) return undefined
  const { value: order, until } = registered
  const now = current(order)
  const isAsRegistered = now.status === 'new' && now.version === 1
  if (!(isAsRegistered || now.undone) || draft.editing?.id === now.id) return undefined
  return {
    id: order.id,
    duration: UNDO_MS,
    until,
    text: es.orders.bar.registered(order.number, order.customerName),
    action: es.orders.bar.undo,
    disabled: saving || undoing,
    onAction: () => void undoRegistration(order),
  }
}
