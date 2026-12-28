import { describe, expect, it } from 'vitest'
import { dayOf, hours, reservation, sampleDayTables } from '@/test/fakeReservations'
import {
  contentOf, filling, formOf, isAsSent, isDayClosed, missingIn, newForm, tablesOf, whenOf, type FormAction, type FormState, type Sent,
} from './reservationForm'
import type { Reservation, ReservationDay, Shift } from './reservations'

const DAY = '2026-12-26'
const now = new Date(2026, 11, 21, 15)
const typed = (field: Extract<FormAction, { type: 'typed' }>['field'], text: string): FormAction => ({ type: 'typed', field, text })
const after = (state: FormState, ...actions: FormAction[]) => actions.reduce(filling, state)

/** The names of the tables on offer, the chosen ones and the lost ones. */
function seen(state: FormState, day?: ReservationDay, editing?: Reservation) {
  const context = { day, editing, now }
  const { free, chosen, lost } = tablesOf(state, context, whenOf(state, context).shift)
  const names = (tables: { name: string }[]) => tables.map(({ name }) => name)
  return { free: names(free), chosen: names(chosen), lost: names(lost) }
}

/** *Mesa 1* (4 seats), *Mesa 2* (8) and *Terraza* (6). *Mesa 1* is taken for
 *  dinner. */
const day = (changes: Partial<ReservationDay> = {}) =>
  dayOf(DAY, { tables: sampleDayTables({ 1: { dinner: 9 } }), ...changes })
const [mesa1, , terrace] = sampleDayTables()

describe('the time', () => {
  it('offers no table until it is valid', () => {
    expect(seen(newForm(DAY), day())).toEqual({ free: [], chosen: [], lost: [] })
    expect(seen(after(newForm(DAY), typed('time', '2')), day()).free).toEqual([])
    expect(seen(after(newForm(DAY), typed('time', '8')), day()).free).toEqual([])
    expect(seen(after(newForm(DAY), typed('time', '20')), day()).free).toEqual(['Mesa 2', 'Terraza'])
  })

  it('waits while the day loads', () => expect(seen(after(newForm(DAY), typed('time', '20')), undefined).free).toEqual([]))

  it('is judged as it is once the field is left', () => {
    const state = after(newForm(DAY), typed('time', '20:3'))
    expect(whenOf(state, { day: day(), editing: undefined, now }).time).toBe('20:00')
    expect(whenOf(filling(state, { type: 'timeLeft' }), { day: day(), editing: undefined, now }).time).toBeUndefined()
  })

  it('has the next date after midnight', () => {
    const late = day({ hours: hours({ dinner: ['18:00', '01:00'] }) })
    const when = whenOf(after(newForm(DAY), typed('time', '00:30')), { day: late, editing: undefined, now })
    expect([when.shift, when.date]).toEqual(['dinner', '2026-12-27'])
  })

  it.each([[new Date(2026, 11, 26, 20, 15), true], [new Date(2026, 11, 26, 19, 59), false], [now, false]])(
    'at %s, 20:00 has passed: %s',
    (at, passed) => {
      const today = day({ today: at === now ? '2026-12-21' : DAY })
      expect(whenOf(after(newForm(DAY), typed('time', '20')), { day: today, editing: undefined, now: at }).hasPassed).toBe(passed)
    },
  )
})

describe('the suggested table', () => {
  it('follows the time, the people and the day', () => {
    const lunch = after(newForm(DAY), typed('time', '13'))
    expect(seen(lunch, day()).chosen).toEqual(['Mesa 1'])
    expect(seen(after(lunch, typed('people', '5')), day()).chosen).toEqual(['Terraza'])
    expect(seen(after(lunch, typed('time', '20')), day()).chosen).toEqual(['Mesa 2'])
    const other = day({ tables: sampleDayTables({ 1: { lunch: 9 } }) })
    expect(seen(lunch, other).chosen).toEqual(['Mesa 2'])
  })

  it('never replaces what the user chose', () => {
    const lunch = after(newForm(DAY), typed('time', '13'), { type: 'table', table: terrace!, chosen: [mesa1!] }, { type: 'table', table: mesa1!, chosen: [mesa1!, terrace!] })
    expect(seen(after(lunch, typed('people', '3')), day()).chosen).toEqual(['Terraza'])
  })

  it('does not come back when the user takes it away', () => {
    const none = after(newForm(DAY), typed('time', '13'), { type: 'table', table: mesa1!, chosen: [mesa1!] })
    expect(seen(none, day()).chosen).toEqual([])
  })
})

describe('a chosen table', () => {
  const chosen = after(newForm(DAY), typed('time', '13'), { type: 'table', table: terrace!, chosen: [mesa1!] })

  it('is dropped and named when someone takes it', () => {
    const taken = day({ tables: sampleDayTables({ 1: { lunch: 9 } }) })
    expect(seen(chosen, taken)).toMatchObject({ chosen: ['Terraza'], lost: ['Mesa 1'] })
  })

  it('is dropped and named in a shift where it is not free', () => {
    expect(seen(after(chosen, typed('time', '20')), day())).toMatchObject({ chosen: ['Terraza'], lost: ['Mesa 1'] })
  })

  it('is named also when it was hidden', () => {
    const hidden = day({ tables: sampleDayTables().slice(1) })
    expect(seen(chosen, hidden).lost).toEqual(['Mesa 1'])
  })

  it('is not named any more once another one is chosen', () => {
    const [, two] = sampleDayTables()
    const again = after(chosen, typed('time', '20'), { type: 'table', table: two!, chosen: [terrace!] })
    expect(seen(again, day())).toMatchObject({ chosen: ['Mesa 2', 'Terraza'], lost: [] })
  })
})

describe('a reservation that is being changed', () => {
  const carla = reservation(9, { businessDay: DAY, startsAt: `${DAY}T20:00`, tables: [mesa1!] })

  it('keeps its tables, which nobody else is offered', () => {
    expect(seen(formOf(carla), day(), carla)).toEqual({ free: ['Mesa 1', 'Mesa 2', 'Terraza'], chosen: ['Mesa 1'], lost: [] })
  })

  it('can stay when it was outside the hours, and nowhere else', () => {
    const noDinner = { day: day({ hours: hours({ dinner: null }) }), editing: carla, now }
    expect(whenOf(formOf(carla), noDinner).shift).toBe('dinner')
    expect(whenOf(after(formOf(carla), typed('time', '21')), noDinner).shift).toBeUndefined()
  })

  it('keeps its shift when new hours put its time in the other one', () => {
    const early = { day: day({ hours: hours({ lunch: ['11:00', '21:00'], dinner: ['21:00', '23:00'] }) }), editing: carla, now }
    expect(whenOf(formOf(carla), early).shift).toBe('dinner')
    expect(whenOf(after(formOf(carla), typed('time', '20:30')), early).shift).toBe('lunch')
  })

  it('can stay on a day that closed', () => {
    const closed = day({ hours: hours({ lunch: null, dinner: null }) })
    expect([isDayClosed(closed, carla), isDayClosed(closed, undefined)]).toEqual([false, true])
  })
})

describe('what was sent', () => {
  const carla = reservation(9, { businessDay: DAY, startsAt: `${DAY}T20:00`, note: 'cumpleaños', tables: [mesa1!, terrace!] })
  const sentFor = (businessDay: string, shift: Shift): Sent =>
    ({ content: contentOf(formOf({ ...carla, businessDay }), '20:00', [mesa1!]), shift })
  const freeAt = (time: string, sent: Sent) => {
    const context = { day: day(), editing: undefined, sent: [sent], now }
    const state = after(newForm(DAY), typed('time', time))
    return tablesOf(state, context, whenOf(state, context).shift).free.map(({ name }) => name)
  }

  it('has its tables still on offer, because it may be what holds them', () => {
    expect(freeAt('20', sentFor(DAY, 'dinner'))).toEqual(['Mesa 1', 'Mesa 2', 'Terraza'])
  })

  it.each<[string, Shift]>([[DAY, 'lunch'], ['2026-12-27', 'dinner']])('has none on offer at another time: %s, %s', (businessDay, shift) =>
    expect(freeAt('20', sentFor(businessDay, shift))).toEqual(['Mesa 2', 'Terraza']),
  )

  it('is recognised once it is saved, whatever the order of its tables', () => {
    const sent: Sent = { content: contentOf(formOf(carla), '20:00', [terrace!, mesa1!]), shift: 'dinner' }
    expect(isAsSent({ ...carla, version: 2 }, [sent])).toBe(true)
    const others: Partial<Reservation>[] = [{ note: '' }, { people: null }, { tables: [mesa1!] }, { startsAt: `${DAY}T21:00` }]
    expect(others.filter((other) => isAsSent({ ...carla, ...other }, [sent]))).toEqual([])
  })
})

describe('what is missing', () => {
  const full = after(newForm(DAY), typed('customerName', ' Carla '), typed('phone', '70712345'), typed('time', '20'), typed('people', '6'))

  it('is everything at first, in the order of the fields', () => {
    expect(missingIn(newForm(DAY), undefined, [])).toEqual(['customerName', 'phone', 'time', 'tables'])
  })

  it('is nothing once it is filled', () => expect(missingIn(full, '20:00', [terrace!])).toEqual([]))

  it.each(['7071', 'Carla', '70712345 ext'])('is the phone number with «%s»', (phone) => {
    expect(missingIn(after(full, typed('phone', phone)), '20:00', [terrace!])).toEqual(['phone'])
  })

  it.each(['0', '201', '2.5', 'dos'])('is the number of people with «%s»', (people) => {
    expect(missingIn(after(full, typed('people', people)), '20:00', [terrace!])).toEqual(['people'])
  })

  it('is sent without spaces around it', () => {
    expect(contentOf(full, '20:00', [terrace!])).toEqual({
      customerName: 'Carla', phone: '70712345', day: DAY, time: '20:00', people: 6, tableIds: [4], note: '',
    })
    expect(contentOf(after(full, typed('people', ' ')), '20:00', [terrace!]).people).toBeNull()
  })

  it.each(['+591\u00a070712345', '+591\t70712345'])('is sent with normal spaces in the phone number: %j', (phone) => {
    expect(contentOf(after(full, typed('phone', phone)), '20:00', [terrace!]).phone).toBe('+591 70712345')
  })
})
