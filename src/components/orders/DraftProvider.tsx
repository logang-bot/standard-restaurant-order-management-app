import { createContext, useContext, useReducer, useRef, useState, type ReactNode } from 'react'
import { ApiError, errorText } from '@/lib/api'
import {
  barLines, caughtUp, contentOf, draftOf, drafting, newDraft,
  type BarLine, type Conflict, type Draft, type DraftAction, type OrderContent,
} from '@/lib/draft'
import { useMenu } from '@/lib/menu'
import { useOrders, type Order } from '@/lib/orders'
import { es } from '@/strings/es'
import { useEdited } from './useEdited'

/** Why an order looks like another one. */
export type Match = 'items' | 'customer'

/** What came of sending the order in the bar. */
export type Outcome =
  | { kind: 'registered' | 'edited'; order: Order }
  | { kind: 'duplicate'; order: Order; match: Match }
  /** An earlier try did save it. The bar is now editing that order. */
  | { kind: 'alreadySaved'; order: Order }
  /** `text` says why, unless the view already shows it. */
  | { kind: 'refused'; text?: string }

export interface DraftValue {
  /** The one in the bar. */
  draft: Draft
  lines: BarLine[]
  /** Why the changes to an order can't be saved any more. */
  conflict: Conflict | undefined
  /** How many are set aside. */
  waiting: number
  /** The one that comes back when the one in the bar is finished. */
  next: Draft | undefined
  /** An order is being edited, in the bar or set aside. */
  editing: boolean
  /** Whether it is this one. */
  isEdited: (order: Order) => boolean
  /** The one in the bar is on its way. Nothing in it may change. */
  saving: boolean
  /** An undo is on its way, and will put its order in the bar. */
  undoing: boolean
  dispatch: (action: DraftAction) => void
  /** Saves the one in the bar. `confirmed` is the order it looks like, once
   *  someone said that it isn't the same. Resolves to nothing if it was already
   *  on its way, or an undo was. */
  send: (confirmed?: Order) => Promise<Outcome | undefined>
  /** Undoes a registration, and puts the order back in the bar. Resolves to
   *  whether it did: not while another request is on its way. */
  undo: (order: Order) => Promise<boolean>
}

const DraftContext = createContext<DraftValue | null>(null)

/**
 * The orders that aren't saved yet, and how they are saved. Above Administrar
 * and the order view, so nothing is lost by going from one to the other, by a
 * lock, or when someone else signs in.
 */
export function DraftProvider({ children }: { children: ReactNode }) {
  const { menu, reload: reloadMenu } = useMenu()
  const orders = useOrders()
  const [drafts, dispatch] = useReducer(drafting, undefined, () => [newDraft()])
  const [saving, setSaving] = useState(false)
  const [undoing, setUndoing] = useState(false)
  // Only one of them at a time: an undo changes which order is in the bar.
  // State is too late to stop a double click.
  const busy = useRef(false)

  const inBar = drafts.at(-1)!
  const edited = useEdited(inBar)
  const draft = caughtUp(inBar, edited)
  const lines = barLines(draft, menu)
  const { key, editing } = draft

  async function send(confirmed?: Order): Promise<Outcome | undefined> {
    if (busy.current) return
    busy.current = true
    setSaving(true)
    const content = contentOf(draft, lines)
    try {
      const order = editing
        ? await orders.save('PUT', `/api/orders/${editing.id}`, { ...content, version: editing.version })
        : await orders.save('POST', '/api/orders', {
            ...content,
            idempotencyKey: key,
            confirmedDuplicateId: confirmed?.id,
          })
      dispatch({ type: 'finish', key, next: newDraft() })
      return { kind: editing ? 'edited' : 'registered', order }
    } catch (err) {
      return refused(err, content)
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  /** What to do about a refusal. The draft stays in every case. */
  function refused(err: unknown, content: OrderContent): Outcome {
    const { code, data } = err instanceof ApiError ? err : { code: 'unknown', data: undefined }
    switch (code) {
      case 'order_duplicate':
        return { kind: 'duplicate', ...(data as { order: Order; match: Match }) }
      case 'order_key_used': {
        const { order } = data as { order: Order }
        dispatch({ type: 'edit', key, order })
        return { kind: 'alreadySaved', order }
      }
      case 'order_changed':
      case 'order_not_editable':
        dispatch({ type: 'refused', key, conflict: code === 'order_changed' ? 'changed' : 'notEditable' })
        orders.reload()
        return { kind: 'refused' }
      case 'session_required':
        // The app is asking who is working.
        return { kind: 'refused' }
      case 'network':
        if (editing) dispatch({ type: 'unanswered', key, editing, content })
        return { kind: 'refused', text: editing ? es.orders.bar.notSaved : es.orders.bar.notRegistered }
      case 'order_total_changed':
      case 'order_item_unavailable':
        reloadMenu()
    }
    return { kind: 'refused', text: errorText(err) }
  }

  async function undo(order: Order) {
    if (busy.current) return false
    busy.current = true
    setUndoing(true)
    try {
      await orders.save('POST', `/api/orders/${order.id}/undo`, undefined)
      dispatch({ type: 'open', draft: draftOf(order) })
      return true
    } catch (err) {
      orders.reload()
      throw err
    } finally {
      busy.current = false
      setUndoing(false)
    }
  }

  return (
    <DraftContext.Provider
      value={{
        draft,
        lines,
        conflict: saving ? undefined : conflictOf(draft, edited),
        waiting: drafts.length - 1,
        next: drafts.at(-2),
        editing: drafts.some((other) => other.editing),
        isEdited: (order) => drafts.some((other) => other.editing?.id === order.id),
        saving,
        undoing,
        dispatch,
        send,
        undo,
      }}
    >
      {children}
    </DraftContext.Provider>
  )
}

/** Compares an order being edited with how it is now. While its changes are on
 *  their way this says nothing: the news of them can arrive before the answer. */
function conflictOf({ editing, conflict }: Draft, now: Order | undefined): Conflict | undefined {
  if (!editing) return undefined
  if (now && now.status !== 'new') return 'notEditable'
  if (now && now.version !== editing.version) return 'changed'
  return conflict
}

export function useDraft(): DraftValue {
  const value = useContext(DraftContext)
  if (!value) throw new Error('useDraft must be used inside DraftProvider')
  return value
}
