import type { Menu, MenuItem } from './menu'
import type { Order, Service } from './orders'
import { newKey } from './key'

/** The backend checks the same limits (backend/src/orders.rs). */
export const MAX_CUSTOMER_NAME = 40
export const MAX_LINES = 50
export const MAX_QUANTITY = 99
export const MAX_NOTE = 80

export interface DraftLine {
  itemId: number
  quantity: number
  note: string
}

/** What an order says, as it is sent. */
export interface OrderContent {
  customerName: string
  service: Service
  lines: DraftLine[]
  totalCentavos: number
}

/** Why the changes to an order can't be saved any more. */
export type Conflict = 'changed' | 'notEditable'

/** An order that isn't saved yet. Its dishes have no name or price: those come
 *  from the menu, so a change there is in the bar too. */
export interface Draft {
  /** Goes with the request to save it. It stays until that succeeds, so trying
   *  again can't save the order twice. */
  key: string
  customerName: string
  service: Service
  lines: DraftLine[]
  /** The order it changes, as it was when the edit began. */
  editing?: Order
  /** The backend refused those changes. */
  conflict?: Conflict
  /** Those changes as they were last sent without an answer. They may have been
   *  saved. */
  unanswered?: OrderContent
}

/** What happens to the drafts. The last one is in the bar, and the others wait
 *  below it. Except for the last four, it's always about the one in the bar. */
export type DraftAction =
  | { type: 'add'; itemId: number }
  | { type: 'remove'; itemId: number }
  /** At most this many of a dish. */
  | { type: 'limit'; itemId: number; quantity: number }
  | { type: 'note'; itemId: number; note: string }
  | { type: 'name'; customerName: string }
  | { type: 'service'; service: Service }
  /** Puts another draft in the bar, and sets this one aside. */
  | { type: 'open'; draft: Draft }
  /** Saved, emptied or discarded. `next` takes its place if none waits. */
  | { type: 'finish'; key: string; next: Draft }
  /** It had been saved already: the rest is a change to that order. */
  | { type: 'edit'; key: string; order: Order }
  | { type: 'refused'; key: string; conflict: Conflict }
  /** `editing` is the order that the changes were sent for. */
  | { type: 'unanswered'; key: string; editing: Order; content: OrderContent }

export function newDraft(): Draft {
  return { key: newKey(), customerName: '', service: 'dine_in', lines: [] }
}

/** A new draft with everything an order had. */
export function draftOf({ customerName, service, lines }: Order): Draft {
  return {
    ...newDraft(),
    customerName,
    service,
    lines: lines.map(({ itemId, quantity, note }) => ({ itemId, quantity, note })),
  }
}

/** A draft that changes an order. */
export function editOf(order: Order): Draft {
  return { ...draftOf(order), editing: order }
}

/** What a draft says, with its lines as the bar shows them. */
export const contentOf = ({ customerName, service, lines }: Draft, shown: BarLine[]): OrderContent => ({
  customerName: customerName.trim(),
  service,
  lines,
  totalCentavos: totalOf(shown),
})

/** A draft whose changes were saved without an answer goes on from the order that
 *  has them, `now`. */
export function caughtUp(draft: Draft, now: Order | undefined): Draft {
  const wasSaved = now && draft.unanswered && says(now, draft.unanswered)
  return wasSaved ? { ...draft, editing: now, conflict: undefined } : draft
}

const says = (order: Order, { customerName, service, lines, totalCentavos }: OrderContent) =>
  order.customerName === customerName &&
  order.service === service &&
  order.totalCentavos === totalCentavos &&
  order.lines.length === lines.length &&
  order.lines.every((line, index) => isSameLine(line, lines[index]!))

const isSameLine = (one: DraftLine, other: DraftLine) =>
  one.itemId === other.itemId && one.quantity === other.quantity && one.note === other.note

/** A new order with nothing worth keeping. */
export function isEmpty(draft: Draft): boolean {
  return !draft.editing && draft.lines.length === 0 && draft.customerName.trim() === ''
}

/** The limit that keeps one more of a dish out. */
export function addProblem(draft: Draft, itemId: number): 'quantity' | 'lines' | undefined {
  const line = draft.lines.find((line) => line.itemId === itemId)
  if (line) return line.quantity >= MAX_QUANTITY ? 'quantity' : undefined
  return draft.lines.length >= MAX_LINES ? 'lines' : undefined
}

export function drafting(drafts: Draft[], action: DraftAction): Draft[] {
  const top = drafts.at(-1)!
  const replace = (key: string, changes: Partial<Draft>) =>
    drafts.map((draft) => (draft.key === key ? { ...draft, ...changes } : draft))
  const change = (changes: Partial<Draft>) => replace(top.key, changes)
  const changeLine = (itemId: number, next: (line: DraftLine) => DraftLine) =>
    change({
      lines: top.lines
        .map((line) => (line.itemId === itemId ? next(line) : line))
        .filter((line) => line.quantity > 0),
    })

  switch (action.type) {
    case 'add': {
      const { itemId } = action
      if (addProblem(top, itemId)) return drafts
      if (top.lines.some((line) => line.itemId === itemId)) {
        return changeLine(itemId, (line) => ({ ...line, quantity: line.quantity + 1 }))
      }
      return change({ lines: [...top.lines, { itemId, quantity: 1, note: '' }] })
    }
    case 'remove':
      return changeLine(action.itemId, (line) => ({ ...line, quantity: line.quantity - 1 }))
    case 'limit':
      return changeLine(action.itemId, (line) => ({
        ...line,
        quantity: Math.min(line.quantity, action.quantity),
      }))
    case 'note':
      return changeLine(action.itemId, (line) => ({ ...line, note: action.note.trim() }))
    case 'name':
      return change({ customerName: action.customerName })
    case 'service':
      return change({ service: action.service })
    case 'open':
      return [...(isEmpty(top) ? drafts.slice(0, -1) : drafts), action.draft]
    case 'finish': {
      const rest = drafts.filter((draft) => draft.key !== action.key)
      return rest.length > 0 ? rest : [action.next]
    }
    case 'edit':
      return replace(action.key, { editing: action.order })
    case 'refused':
      return replace(action.key, { conflict: action.conflict })
    case 'unanswered':
      return replace(action.key, { editing: action.editing, unanswered: action.content })
  }
}

/** A line as the bar shows it. */
export interface BarLine extends DraftLine {
  name: string
  priceCentavos: number
  /** How many the order being edited already has. */
  kept: number
  /** Why there can't be as many as there are. */
  problem?: 'soldOut' | 'hidden'
  canAdd: boolean
}

export const isAvailable = (item: MenuItem | undefined) => !!item?.active && !item.soldOut

/** Joins the dishes of a draft with the menu. A dish that the order being
 *  edited already had keeps its name and price, and its quantity needs nobody's
 *  permission: the kitchen already counts on it. */
export function barLines(draft: Draft, menu: Menu | undefined): BarLine[] {
  return draft.lines.map((line) => {
    const item = menu?.items.find((item) => item.id === line.itemId)
    const had = draft.editing?.lines.find((other) => other.itemId === line.itemId)
    const kept = had?.quantity ?? 0
    const allowed = isAvailable(item) ? MAX_QUANTITY : kept
    return {
      ...line,
      name: had?.name ?? item?.name ?? '',
      priceCentavos: had?.unitPriceCentavos ?? item?.priceCentavos ?? 0,
      kept,
      ...(line.quantity > allowed && { problem: item?.active ? 'soldOut' : 'hidden' }),
      canAdd: line.quantity < allowed,
    }
  })
}

export const countOf = (lines: { quantity: number }[]) =>
  lines.reduce((sum, line) => sum + line.quantity, 0)

export const totalOf = (lines: BarLine[]) =>
  lines.reduce((sum, line) => sum + line.quantity * line.priceCentavos, 0)
