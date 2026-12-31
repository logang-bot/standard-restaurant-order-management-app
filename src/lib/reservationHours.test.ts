import { describe, expect, it } from 'vitest'
import { hours } from '@/test/fakeReservations'
import { checkHours, shiftAt, timesIn } from './reservationHours'
import type { Hours } from './reservations'

const DAY_START = '04:00'
const USUAL = hours()
const check = (typed: Hours) => checkHours({ typed, saved: USUAL, dayStart: DAY_START })
const errors = (typed: Hours) => {
  const checked = check(typed)
  return 'errors' in checked ? checked.errors : {}
}

describe('shiftAt', () => {
  const late = hours({ dinner: ['18:00', '04:00'] })
  it.each([
    ['10:59', undefined],
    ['11:00', 'lunch'],
    ['15:59', 'lunch'],
    ['16:00', undefined],
    ['17:59', undefined],
    ['18:00', 'dinner'],
    ['22:59', 'dinner'],
    ['23:00', undefined],
  ])('%s is for %s', (time, shift) => expect(shiftAt(time, USUAL, DAY_START)).toBe(shift))

  it.each(['23:00', '00:30', '03:59'])('%s is part of a late dinner', (time) =>
    expect(shiftAt(time, late, DAY_START)).toBe('dinner'),
  )

  it('is nothing in a shift that is off', () => {
    expect(shiftAt('20:00', hours({ dinner: null }), DAY_START)).toBeUndefined()
  })
})

describe('timesIn', () => {
  const lunch = (starts: string, ends: string) => timesIn(hours({ lunch: [starts, ends] }).lunch, DAY_START)

  it('has every half hour of a shift, without its end', () => {
    expect(lunch('11:00', '13:00')).toEqual(['11:00', '11:30', '12:00', '12:30'])
  })

  it('goes by the clock when the shift starts between two half hours', () => {
    expect(lunch('11:15', '12:45')).toEqual(['11:30', '12:00', '12:30'])
  })

  it('has the times after midnight at the end of a late dinner', () => {
    expect(timesIn(hours({ dinner: ['22:30', '01:00'] }).dinner, DAY_START)).toEqual(['22:30', '23:00', '23:30', '00:00', '00:30'])
  })

  it('has none in a shift that is off', () => {
    expect(timesIn(hours({ dinner: null }).dinner, DAY_START)).toEqual([])
  })
})

describe('checkHours', () => {
  it('writes the times that were typed as times', () => {
    expect(check(hours({ lunch: ['1130', '15'], dinner: ['19.00', '1:00'] }))).toEqual({
      hours: hours({ lunch: ['11:30', '15:00'], dinner: ['19:00', '01:00'] }),
    })
  })

  it.each([
    ['one minute', { lunch: ['11:00', '11:01'] }],
    ['an end at four', { dinner: ['19:00', '04:00'] }],
    ['one right after the other', { lunch: ['11:00', '17:00'], dinner: ['17:00', '23:00'] }],
    ['a long lunch without dinner', { lunch: ['11:00', '20:00'], dinner: null }],
    ['both off', { lunch: null, dinner: null }],
  ] as const)('accepts %s', (_, changes) => expect(check(hours(changes))).toHaveProperty('hours'))

  it.each([
    ['backwards', { lunch: ['16:00', '11:00'] }, 'lunch.ends', /después de las 16:00/],
    ['no time at all', { lunch: ['12:00', '12:00'] }, 'lunch.ends', /después de las 12:00/],
    ['one minute too late', { dinner: ['19:00', '04:01'] }, 'dinner.ends', /a más tardar a las 04:00/],
    ['a word', { dinner: ['ocho', '23:00'] }, 'dinner.starts', 'Escriba una hora como 20:00.'],
    ['a lunch into dinner', { lunch: ['11:00', '19:00'] }, 'lunch.ends', 'El almuerzo tiene que terminar antes de que empiece la cena.'],
  ] as const)('refuses %s at its field', (_, changes, field, text) => {
    const found = errors(hours(changes))
    expect(Object.keys(found)).toEqual([field])
    expect(found[field]).toMatch(text)
  })

  it('says every time that can not be understood', () => {
    expect(Object.keys(errors(hours({ lunch: ['x', ''], dinner: ['18', 'y'] })))).toEqual(['lunch.starts', 'lunch.ends', 'dinner.ends'])
  })

  it('keeps the times of a shift that is off, and the saved ones if they make no sense', () => {
    const off = (starts: string, ends: string) => ({ ...USUAL, dinner: { open: false, starts, ends } })
    expect(check(off('19', '1'))).toEqual({ hours: off('19:00', '01:00') })
    expect(check(off('ocho', '1'))).toEqual({ hours: off('18:00', '23:00') })
  })
})
