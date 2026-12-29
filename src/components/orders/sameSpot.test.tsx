import { fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, orderList, sampleOrder } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import {
  barLines, customer, inCard, isBarInView, openCounter, tap, tapAt, tile,
} from '@/test/orderView'
import { button, reduceMotion } from '@/test/renderApp'

let backend: FakeBackend

beforeEach(async () => {
  FakeSocket.reset()
  reduceMotion()
  backend = new FakeBackend()
  backend.orders = orderList([sampleOrder(7)])
  await openCounter(backend)
  vi.useFakeTimers({ toFake: ['Date'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const HERE = { x: 300, y: 200 }
const pass = (ms: number) => vi.setSystemTime(Date.now() + ms)

describe('taps while the tiles move', () => {
  it('two quick ones on the first dish are two of it, whatever is there now', () => {
    tapAt(HERE, tile('Silpancho'))
    tapAt(HERE, tile('Api'))
    expect(barLines()).toEqual(['2× Silpancho'])
  })

  it('three are three', () => {
    tapAt(HERE, tile('Silpancho'))
    tapAt(HERE, tile('Api'))
    tapAt(HERE, tile('Api'))
    expect(barLines()).toEqual(['3× Silpancho'])
  })

  it('do not reach the bar that is there now', () => {
    tapAt(HERE, tile('Silpancho'))
    tapAt(HERE, button('Vaciar'))
    expect(barLines()).toEqual(['2× Silpancho'])
  })

  it('do not give the focus to the name that is there now', () => {
    tapAt(HERE, tile('Silpancho'))
    const pressed = fireEvent.mouseDown(customer(), { clientX: HERE.x, clientY: HERE.y, button: 0, detail: 2 })
    // Not prevented by the press alone, which is how a browser gives the focus.
    expect(pressed).toBe(true)
    const pointer = fireEvent.pointerDown(customer(), { clientX: HERE.x, clientY: HERE.y, button: 0 })
    expect(pointer).toBe(false)
    expect(fireEvent.mouseDown(customer(), { clientX: HERE.x, clientY: HERE.y, button: 0, detail: 2 })).toBe(false)
  })

  it('on another dish add that one', () => {
    tapAt(HERE, tile('Silpancho'))
    tapAt({ x: 500, y: 200 }, tile('Api'))
    expect(barLines()).toEqual(['1× Silpancho', '1× Api'])
  })

  it('9px away are for what is there', () => {
    tapAt(HERE, tile('Silpancho'))
    tapAt({ x: HERE.x + 9, y: HERE.y }, tile('Api'))
    expect(barLines()).toEqual(['1× Silpancho', '1× Api'])
  })

  it('8px away are for the same dish: a finger is never quite still', () => {
    tapAt(HERE, tile('Silpancho'))
    tapAt({ x: HERE.x + 8, y: HERE.y }, tile('Api'))
    expect(barLines()).toEqual(['2× Silpancho'])
  })

  it('after a second are for what is there', () => {
    tapAt(HERE, tile('Silpancho'))
    pass(1001)
    tapAt(HERE, tile('Api'))
    expect(barLines()).toEqual(['1× Silpancho', '1× Api'])
  })

  it('stop at 99 of a dish', () => {
    tapAt(HERE, tile('Silpancho'))
    for (let n = 0; n < 98; n++) tap('Silpancho')
    tapAt(HERE, tile('Api'))
    expect(barLines()).toEqual(['99× Silpancho'])
  })
})

describe('taps when the bar goes away', () => {
  it('one too many on the − button adds nothing', () => {
    tap('Api')
    pass(2000)
    tapAt(HERE, button('Quitar uno: Api'))
    expect(isBarInView()).toBe(false)
    tapAt(HERE, tile('Silpancho'))
    expect(barLines()).toEqual([])
    expect(isBarInView()).toBe(false)
  })

  it('are for what is there after a second', () => {
    tap('Api')
    pass(2000)
    tapAt(HERE, button('Quitar uno: Api'))
    pass(1001)
    tapAt(HERE, tile('Silpancho'))
    expect(barLines()).toEqual(['1× Silpancho'])
  })
})

describe('taps when something else opened the bar', () => {
  it('do nothing after Editar', () => {
    tapAt(HERE, inCard(7).getByRole('button', { name: /^Editar/ }))
    const before = barLines()
    tapAt(HERE, tile('Api'))
    expect(barLines()).toEqual(before)
  })
})

describe('with the keyboard', () => {
  it('two Enter are two, and the tile keeps the focus', async () => {
    const user = userEvent.setup({ delay: null })
    tile('Api').focus()
    await user.keyboard('{Enter}{Enter}')
    expect(barLines()).toEqual(['2× Api'])
    expect(tile('Api')).toHaveFocus()
  })
})
