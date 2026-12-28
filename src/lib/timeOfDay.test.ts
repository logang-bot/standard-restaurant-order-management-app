import { describe, expect, it } from 'vitest'
import { calendarDay, endMinuteOf, minuteOf, parseTime, parseTyping, wallClock } from './timeOfDay'

const START = '04:00'

describe('parseTime', () => {
  it.each([
    ['20:00', '20:00'],
    ['20.00', '20:00'],
    ['2000', '20:00'],
    ['830', '08:30'],
    ['8', '08:00'],
    ['20', '20:00'],
    [' 0:05 ', '00:05'],
  ])('reads «%s» as %s', (typed, time) => expect(parseTime(typed)).toBe(time))

  it.each(['24:00', '12:60', 'ocho', '', '20:0', '20:', '12345', '-8'])('does not read «%s»', (typed) =>
    expect(parseTime(typed)).toBeUndefined(),
  )

  it.each(['130', '203', '030'])('does not guess between two times with «%s»', (typed) =>
    expect(parseTime(typed)).toBeUndefined(),
  )
})

describe('parseTyping', () => {
  it.each([
    ['2', undefined],
    ['20', '20:00'],
    ['20:', '20:00'],
    ['20:3', '20:00'],
    ['203', '20:00'],
    ['2030', '20:30'],
    ['8', '08:00'],
    ['830', '08:30'],
    ['99', undefined],
  ])('takes «%s» as %s for now', (typed, time) => expect(parseTyping(typed)).toBe(time))

  it('never says another time than the one that is read in the end', () => {
    const ofLength = (length: number) => Array.from({ length: 10 ** length }, (_, n) => String(n).padStart(length, '0'))
    const differs = (typed: string) => {
      const [now, end] = [parseTyping(typed), parseTime(typed)]
      return now !== undefined && end !== undefined && now !== end
    }
    expect([1, 2, 3, 4].flatMap(ofLength).filter(differs)).toEqual([])
  })
})

describe('the business day', () => {
  it('counts the minutes from its start', () => {
    expect(['04:00', '23:00', '01:00', '03:59'].map((time) => minuteOf(time, START))).toEqual([0, 1140, 1260, 1439])
    expect(endMinuteOf('04:00', START)).toBe(1440)
  })

  it('goes on after midnight, on the next date', () => {
    expect(calendarDay('2026-12-26', '03:59', START)).toBe('2026-12-27')
    expect(calendarDay('2026-12-26', '04:00', START)).toBe('2026-12-26')
    expect(calendarDay('2026-12-31', '00:30', START)).toBe('2027-01-01')
  })
})

describe('wallClock', () => {
  it('is the local time', () => expect(wallClock(new Date(2026, 11, 6, 9, 5))).toBe('2026-12-06T09:05'))
})
