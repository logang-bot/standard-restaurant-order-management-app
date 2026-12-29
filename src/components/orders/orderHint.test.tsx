import { fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { FakeBackend } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { announce, openCounter, search, tap, tiles } from '@/test/orderView'
import { click, reduceMotion } from '@/test/renderApp'

let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  reduceMotion()
  backend = new FakeBackend()
})

const hint = () => document.querySelector('[data-hint]')

describe('the hint without the bar', () => {
  it('says how to begin, and how to mark a dish sold out', async () => {
    await openCounter(backend)
    expect(hint()).toHaveTextContent('Elija los productos para agregarlos al pedido')
    expect(screen.getByText('Clic derecho en un producto para marcarlo agotado')).toHaveClass('any-pointer-coarse:hidden')
  })

  it('has the words for a touch screen', async () => {
    await openCounter(backend)
    const touch = screen.getByText('Mantenga presionado uno para marcarlo agotado')
    expect(touch).toHaveClass('hidden', 'any-pointer-coarse:block')
  })

  it('goes away with the first dish, and comes back without any', async () => {
    await openCounter(backend)
    tap('Api')
    expect(hint()).toBeNull()
    click('Quitar uno: Api')
    expect(hint()).not.toBeNull()
  })

  it('is there for a search that finds something, and not for one that finds nothing', async () => {
    await openCounter(backend)
    fireEvent.change(search(), { target: { value: 'sil' } })
    expect(tiles()).toHaveLength(1)
    expect(hint()).not.toBeNull()
    fireEvent.change(search(), { target: { value: 'zzz' } })
    expect(hint()).toBeNull()
  })

  it('is not there without dishes in the menu', async () => {
    await openCounter(backend)
    backend.menu = { ...backend.menu, items: [] }
    await announce('menu.changed')
    expect(screen.getByText('Agréguelos en Administrar → Productos.')).toBeInTheDocument()
    expect(hint()).toBeNull()
  })
})
