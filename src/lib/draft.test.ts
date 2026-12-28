import { describe, expect, it } from 'vitest'
import { category, menuItem } from '@/test/fakeBackend'
import {
  MAX_LINES, MAX_QUANTITY, addProblem, barLines, caughtUp, contentOf, countOf, draftOf, drafting, editOf, isEmpty, newDraft, totalOf,
  type Draft, type DraftAction,
} from './draft'
import type { Menu } from './menu'
import type { Order } from './orders'

const SILPANCHO = 11
const API = 31
const CHAIRO = 21

function menu(changes: Partial<Record<number, Parameters<typeof menuItem>[3]>> = {}): Menu {
  return {
    businessDay: '2026-12-26',
    categories: [category(1, 'Platos'), category(2, 'Sopas'), category(3, 'Bebidas')],
    items: [
      menuItem(SILPANCHO, 1, 'Silpancho', { priceCentavos: 3500, ...changes[SILPANCHO] }),
      menuItem(CHAIRO, 2, 'Chairo', { priceCentavos: 1800, ...changes[CHAIRO] }),
      menuItem(API, 3, 'Api', { priceCentavos: 650, ...changes[API] }),
    ],
  }
}

const order: Order = {
  id: 7,
  businessDay: '2026-12-26',
  number: 7,
  customerName: 'Doña Elena',
  service: 'takeaway',
  status: 'new',
  undone: false,
    cancelReason: null,
    finishedAt: null,
  version: 2,
  totalCentavos: 3600,
  createdAt: '2026-12-26T16:20:11.120Z',
  createdBy: { id: 2, name: 'Ana' },
  lines: [{ itemId: CHAIRO, name: 'Chairo paceño', unitPriceCentavos: 1800, quantity: 2, note: 'sin chuño' }],
}

/** The drafts after each action in turn. */
const after = (drafts: Draft[], ...actions: DraftAction[]) => actions.reduce(drafting, drafts)
const top = (drafts: Draft[]) => drafts.at(-1)!
const add = (itemId: number): DraftAction => ({ type: 'add', itemId })
const remove = (itemId: number): DraftAction => ({ type: 'remove', itemId })
const quantities = (draft: Draft) => draft.lines.map((line) => [line.itemId, line.quantity])

describe('a new draft', () => {
  it('is empty, for here, and has a key of its own', () => {
    const draft = newDraft()
    expect(draft).toMatchObject({ customerName: '', service: 'dine_in', lines: [] })
    expect(draft.key).toMatch(/^[0-9a-f]{32}$/)
    expect(newDraft().key).not.toBe(draft.key)
  })
})

describe('changing the draft in the bar', () => {
  it('adds one of a dish, in the order they were first added', () => {
    const drafts = after([newDraft()], add(SILPANCHO), add(API), add(SILPANCHO))
    expect(quantities(top(drafts))).toEqual([[SILPANCHO, 2], [API, 1]])
  })

  it('removes one, and the line with the last one', () => {
    const drafts = after([newDraft()], add(SILPANCHO), add(SILPANCHO), add(API), remove(SILPANCHO))
    expect(quantities(top(drafts))).toEqual([[SILPANCHO, 1], [API, 1]])
    expect(quantities(top(after(drafts, remove(SILPANCHO))))).toEqual([[API, 1]])
    expect(quantities(top(after(drafts, remove(CHAIRO))))).toEqual([[SILPANCHO, 1], [API, 1]])
  })

  it('takes a dish down to what it may have', () => {
    const drafts = after([newDraft()], add(CHAIRO), add(CHAIRO), add(CHAIRO), add(API))
    const limit = (quantity: number): DraftAction => ({ type: 'limit', itemId: CHAIRO, quantity })
    expect(quantities(top(after(drafts, limit(2))))).toEqual([[CHAIRO, 2], [API, 1]])
    expect(quantities(top(after(drafts, limit(5))))).toEqual([[CHAIRO, 3], [API, 1]])
    expect(quantities(top(after(drafts, limit(0))))).toEqual([[API, 1]])
  })

  it('keeps a note without the spaces around it, and an empty one removes it', () => {
    const note = (text: string): DraftAction => ({ type: 'note', itemId: API, note: text })
    const drafts = after([newDraft()], add(SILPANCHO), add(API), note(' sin hielo '))
    expect(top(drafts).lines.map((line) => line.note)).toEqual(['', 'sin hielo'])
    expect(top(after(drafts, add(API))).lines[1]).toEqual({ itemId: API, quantity: 2, note: 'sin hielo' })
    expect(top(after(drafts, note('  '))).lines[1]!.note).toBe('')
  })

  it('changes the name and the service', () => {
    const drafts = after(
      [newDraft()],
      { type: 'name', customerName: 'Carla ' },
      { type: 'service', service: 'takeaway' },
    )
    // The space may be before a surname.
    expect(top(drafts)).toMatchObject({ customerName: 'Carla ', service: 'takeaway' })
  })

  it('keeps the key whatever changes', () => {
    const draft = newDraft()
    const drafts = after(
      [draft], add(API), { type: 'name', customerName: 'Carla' }, remove(API), { type: 'service', service: 'takeaway' },
    )
    expect(top(drafts).key).toBe(draft.key)
  })

  it('never goes over the limits', () => {
    const full = after([newDraft()], ...Array.from({ length: MAX_QUANTITY + 1 }, () => add(API)))
    expect(quantities(top(full))).toEqual([[API, 99]])
    expect(addProblem(top(full), API)).toBe('quantity')
    expect(addProblem(top(full), SILPANCHO)).toBeUndefined()

    const long = after([newDraft()], ...Array.from({ length: MAX_LINES + 1 }, (_, n) => add(100 + n)))
    expect(top(long).lines).toHaveLength(50)
    expect(addProblem(top(long), 999)).toBe('lines')
    expect(addProblem(top(long), 100)).toBeUndefined()
  })
})

describe('drafts set aside', () => {
  const carla = after([newDraft()], add(SILPANCHO), { type: 'name', customerName: 'Carla' })[0]!

  it('come back when the one on top is finished', () => {
    const edit = editOf(order)
    const undone = draftOf({ ...order, id: 9 })
    const three = after([carla], { type: 'open', draft: edit }, { type: 'open', draft: undone })
    expect(three.map((draft) => draft.key)).toEqual([carla.key, edit.key, undone.key])
    const two = after(three, { type: 'finish', key: undone.key, next: newDraft() })
    expect(top(two)).toEqual(edit)
    const one = after(two, { type: 'finish', key: edit.key, next: newDraft() })
    expect(one).toEqual([carla])
    const next = newDraft()
    expect(after(one, { type: 'finish', key: carla.key, next })).toEqual([next])
  })

  it('leaves the bar alone when one that is not on top is finished', () => {
    const edit = editOf(order)
    const drafts = after([carla], { type: 'open', draft: edit })
    expect(after(drafts, { type: 'finish', key: carla.key, next: newDraft() })).toEqual([edit])
    expect(after(drafts, { type: 'finish', key: 'other', next: newDraft() })).toEqual(drafts)
  })

  it('are not kept when they have nothing', () => {
    const edit = editOf(order)
    const nothing = after([newDraft()], { type: 'name', customerName: '  ' }, { type: 'service', service: 'takeaway' })
    expect(isEmpty(top(nothing))).toBe(true)
    expect(after(nothing, { type: 'open', draft: edit })).toEqual([edit])
    const onlyName = after([newDraft()], { type: 'name', customerName: 'Rosa' })
    expect(isEmpty(top(onlyName))).toBe(false)
    expect(after(onlyName, { type: 'open', draft: edit })).toHaveLength(2)
    // An edit without dishes is still an edit.
    const emptied = after([edit], { type: 'limit', itemId: CHAIRO, quantity: 0 }, { type: 'name', customerName: '' })
    expect(isEmpty(top(emptied))).toBe(false)
  })

  it('bring back what was emptied', () => {
    const next = newDraft()
    const emptied = after([carla], { type: 'finish', key: carla.key, next })
    expect(emptied).toEqual([next])
    expect(after(emptied, { type: 'open', draft: carla })).toEqual([carla])
  })
})

describe('an order back in the bar', () => {
  it('has everything it had, with a new key', () => {
    const draft = draftOf(order)
    expect(draft).toMatchObject({ customerName: 'Doña Elena', service: 'takeaway' })
    expect(draft).not.toHaveProperty('editing')
    expect(draft.lines).toEqual([{ itemId: CHAIRO, quantity: 2, note: 'sin chuño' }])
    expect(draftOf(order).key).not.toBe(draft.key)
  })

  it('remembers which order it edits', () => {
    expect(editOf(order)).toMatchObject({ customerName: 'Doña Elena', editing: order })
  })

  it('turns the draft in the bar into an edit, with what it has', () => {
    const draft = top(after([newDraft()], add(SILPANCHO), { type: 'name', customerName: 'Elena' }))
    const drafts = after([draft], { type: 'edit', key: draft.key, order })
    expect(top(drafts)).toEqual({ ...draft, editing: order })
  })

  it('says why its changes can not be saved', () => {
    const edit = editOf(order)
    const drafts = after([edit], { type: 'refused', key: edit.key, conflict: 'changed' })
    expect(top(drafts)).toEqual({ ...edit, conflict: 'changed' })
  })
})

describe('an edit that was sent without an answer', () => {
  const sent = after([editOf(order)], add(API))
  const content = contentOf(top(sent), barLines(top(sent), menu()))
  const saved: Order = { ...order, version: 3, totalCentavos: 4250, lines: [...order.lines, { itemId: API, name: 'Api', unitPriceCentavos: 650, quantity: 1, note: '' }] }
  const unanswered = top(after(sent, { type: 'unanswered', key: top(sent).key, editing: order, content }))

  it('goes on from the order that has its changes', () => {
    expect(caughtUp({ ...unanswered, conflict: 'changed' }, saved)).toEqual({ ...unanswered, editing: saved, conflict: undefined })
  })

  it.each<[string, Partial<Order>]>([
    ['name', { customerName: 'Elena' }],
    ['service', { service: 'dine_in' }],
    ['total', { totalCentavos: 4300 }],
    ['dishes', { lines: order.lines }],
    ['notes', { lines: saved.lines.map((line) => ({ ...line, note: '' })) }],
  ])('stays as it was when the order has another %s', (_what, changes) => {
    expect(caughtUp(unanswered, { ...saved, ...changes })).toBe(unanswered)
  })

  it('needs to have been sent', () => expect(caughtUp(top(sent), saved)).toBe(top(sent)))
})

describe('the lines of the bar', () => {
  const lines = (draft: Draft, now: Menu | undefined) => barLines(draft, now)

  it('have the names and prices of the menu', () => {
    const draft = top(after([newDraft()], add(SILPANCHO), add(SILPANCHO), add(API)))
    const shown = lines(draft, menu())
    expect(shown).toEqual([
      { itemId: SILPANCHO, quantity: 2, note: '', name: 'Silpancho', priceCentavos: 3500, kept: 0, canAdd: true },
      { itemId: API, quantity: 1, note: '', name: 'Api', priceCentavos: 650, kept: 0, canAdd: true },
    ])
    expect([countOf(shown), totalOf(shown)]).toEqual([3, 7650])
    expect(totalOf(lines(draft, menu({ [API]: { priceCentavos: 700 } })))).toBe(7700)
  })

  it('say when a dish ran out or was hidden', () => {
    const draft = top(after([newDraft()], add(CHAIRO)))
    expect(lines(draft, menu({ [CHAIRO]: { soldOut: true } }))[0]).toMatchObject({ problem: 'soldOut', canAdd: false })
    expect(lines(draft, menu({ [CHAIRO]: { active: false } }))[0]).toMatchObject({ problem: 'hidden', canAdd: false })
    expect(lines(draft, menu())[0]).not.toHaveProperty('problem')
  })

  it('can not go over 99', () => {
    const full = after([newDraft()], ...Array.from({ length: 99 }, () => add(API)))
    expect(lines(top(full), menu())[0]).toMatchObject({ quantity: 99, canAdd: false })
  })

  it('keep the name, the price and the quantity of the order being edited', () => {
    const edit = editOf(order)
    const soldOut = menu({ [CHAIRO]: { soldOut: true, priceCentavos: 2000 } })
    const [line] = lines(edit, soldOut)
    expect(line).toMatchObject({ name: 'Chairo paceño', priceCentavos: 1800, quantity: 2, kept: 2, canAdd: false })
    expect(line).not.toHaveProperty('problem')
    const more = after([edit], add(CHAIRO))
    expect(lines(top(more), soldOut)[0]).toMatchObject({ quantity: 3, problem: 'soldOut' })
    const fewer = after([edit], remove(CHAIRO))
    expect(lines(top(fewer), soldOut)[0]).toMatchObject({ quantity: 1, canAdd: true })
    expect(lines(edit, menu())[0]).toMatchObject({ canAdd: true })
  })

  it('of an edit are shown also without a menu', () => {
    expect(lines(editOf(order), undefined)[0]).toMatchObject({ name: 'Chairo paceño', quantity: 2, canAdd: false })
  })
})
