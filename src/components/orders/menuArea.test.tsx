import { act, fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, json } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import {
  announce, barLines, customer, dishes, doubleClick, nameCustomer, openCounter, openPill, pillNames, pills, register, said,
  search, selectedPill, tap, tile,
} from '@/test/orderView'
import { askManage, button, click, front, inFront, press, reduceMotion, settle } from '@/test/renderApp'

let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  reduceMotion()
  backend = new FakeBackend()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const menuChanged = () => announce('menu.changed')
const keyboard = (keys: string) => userEvent.setup().keyboard(keys)
const dialogs = () => screen.queryAllByRole('dialog', { hidden: true })

describe('the category pills', () => {
  it('start with the popular dishes, and leave out what has nothing visible', async () => {
    await openCounter(backend)
    expect(pillNames()).toEqual(['Populares', 'Platos', 'Sopas', 'Bebidas'])
    expect(selectedPill()).toBe('Populares')
    expect(dishes()).toEqual(['Silpancho', 'Api'])
  })

  it('show the visible dishes of a category in menu order', async () => {
    await openCounter(backend)
    openPill('Platos')
    expect(selectedPill()).toBe('Platos')
    expect(dishes()).toEqual(['Silpancho', 'Pique macho', 'Salteña de carne'])
  })

  it('start with the first category when nothing is popular', async () => {
    await openCounter(backend)
    for (const id of [11, 13, 31]) backend.changeItem(id, { popular: false })
    await menuChanged()
    expect(pillNames()).toEqual(['Platos', 'Sopas', 'Bebidas'])
    expect(selectedPill()).toBe('Platos')
    expect(dishes()[0]).toBe('Silpancho')
  })

  it('go back to the first one when the selected category disappears', async () => {
    await openCounter(backend)
    openPill('Sopas')
    backend.changeItem(21, { active: false })
    await menuChanged()
    expect(pillNames()).toEqual(['Populares', 'Platos', 'Bebidas'])
    expect(selectedPill()).toBe('Populares')
    // It doesn't come back by itself with the dish.
    backend.changeItem(21, { active: true })
    await menuChanged()
    expect(selectedPill()).toBe('Populares')
  })

  it('are back on the popular dishes after registering', async () => {
    await openCounter(backend)
    openPill('Sopas')
    tap('Chairo')
    nameCustomer('Carla')
    await register()
    expect(selectedPill()).toBe('Populares')
  })
})

describe('the tiles', () => {
  it('have the name and the price, and the category only where it is not obvious', async () => {
    await openCounter(backend)
    expect(tile('Silpancho')).toHaveTextContent(/^PlatosSilpanchoBs\s35,00$/)
    openPill('Platos')
    expect(tile('Silpancho')).toHaveTextContent(/^SilpanchoBs\s35,00$/)
    fireEvent.change(search(), { target: { value: 'chai' } })
    expect(tile('Chairo')).toHaveTextContent(/^SopasChairo/)
  })

  it('say how many of the dish are in the bar', async () => {
    await openCounter(backend)
    tap('Silpancho', 'Silpancho')
    expect(tile('Silpancho')).toHaveAccessibleName(/2 en el pedido/)
    expect(tile('Api')).not.toHaveAccessibleName(/en el pedido/)
  })

  it('say when a dish is sold out, and add nothing', async () => {
    await openCounter(backend)
    backend.changeItem(11, { soldOut: true })
    await menuChanged()
    expect(tile('Silpancho')).toHaveTextContent('Agotado')
    // Still in reach, to make it available again.
    expect(tile('Silpancho')).toHaveAttribute('aria-disabled', 'true')
    expect(tile('Silpancho')).toBeEnabled()
    tap('Silpancho')
    expect(barLines()).toEqual([])
  })

  it('show a price that changed in another window', async () => {
    await openCounter(backend)
    tap('Silpancho')
    backend.changeItem(11, { priceCentavos: 4000 })
    await menuChanged()
    expect(tile('Silpancho')).toHaveTextContent('40,00')
    expect(button(/^Registrar/)).toHaveTextContent('40,00')
  })
})

describe('typing to search', () => {
  it('needs no click, and looks in the whole menu', async () => {
    await openCounter(backend)
    await keyboard('lim')
    expect(search()).toHaveValue('lim')
    expect(dishes()).toEqual(['Limonada'])
    expect(selectedPill()).toBeUndefined()
  })

  it('ignores case and accents, and leaves hidden dishes out', async () => {
    await openCounter(backend)
    await keyboard('SALTENA')
    expect(dishes()).toEqual(['Salteña de carne'])
    await keyboard('{Escape}maja')
    expect(dishes()).toEqual([])
  })

  it('works with the focus on a tile, a pill, the header and Para llevar', async () => {
    await openCounter(backend)
    tap('Api')
    for (const control of [
      tile('Silpancho'), pills().getAllByRole('button')[1]!, button('Ana'), screen.getByRole('radio', { name: 'Para llevar' }),
    ]) {
      control.focus()
      await keyboard('chai')
      expect(search()).toHaveValue('chai')
      await keyboard('{Escape}')
      expect(search()).toHaveValue('')
    }
  })

  it('goes back to the selected category with Esc, from the field or a tile', async () => {
    await openCounter(backend)
    openPill('Bebidas')
    await keyboard('sil{Escape}')
    expect([search().value, selectedPill()]).toEqual(['', 'Bebidas'])
    expect(search()).not.toHaveFocus()
    await keyboard('sil')
    tile('Silpancho').focus()
    await keyboard('{Escape}')
    expect([search().value, dishes()]).toEqual(['', ['Api', 'Limonada']])
  })

  it('starts again after a dish was added from the search', async () => {
    await openCounter(backend)
    await keyboard('lim')
    const user = userEvent.setup()
    await user.click(tile('Limonada'))
    await user.click(tile('Limonada'))
    expect(barLines()).toEqual(['2× Limonada'])
    await user.keyboard('sil')
    expect(search()).toHaveValue('sil')
    // Without adding anything, it goes on.
    pills().getAllByRole('button')[0]!.focus()
    await user.keyboard('p')
    expect(search()).toHaveValue('silp')
  })

  it('starts again also when the field kept the focus', async () => {
    await openCounter(backend)
    await keyboard('lim')
    // Some webviews don't move the focus to a button that is clicked.
    fireEvent.click(tile('Limonada'))
    await keyboard('sil')
    expect(search()).toHaveValue('sil')
  })

  it('does not take what is typed in a field, a dialog or the PIN pad', async () => {
    await openCounter(backend)
    tap('Api')
    customer().focus()
    await keyboard('lim')
    expect([customer().value, search().value]).toEqual(['lim', ''])
    ;(document.activeElement as HTMLElement).blur()

    fireEvent.contextMenu(tile('Api'))
    await keyboard('lim')
    expect(search()).toHaveValue('')
    click('Cancelar')

    await askManage()
    expect(front()).toHaveTextContent('PIN de encargado')
    await keyboard('12a')
    expect(search()).toHaveValue('')
  })

  it('does not take what is typed while a list or a note is open', async () => {
    await openCounter(backend)
    click('Ana')
    expect(front()).toHaveTextContent('Luis')
    await keyboard('lim')
    expect(search()).toHaveValue('')
    expect(dialogs()).toHaveLength(1)
    await press('Escape')
    // The focus goes back to the name a moment later.
    await act(() => new Promise((resolve) => setTimeout(resolve)))

    tap('Api')
    click('Agregar nota: Api')
    button('sin hielo').focus()
    await keyboard('lim')
    expect(search()).toHaveValue('')
  })

  it('does not take shortcuts, spaces or named keys', async () => {
    await openCounter(backend)
    await keyboard('{Control>}l{/Control}{Alt>}l{/Alt}{Meta>}l{/Meta}{Enter}{Tab}{F2}')
    expect(search()).toHaveValue('')
    tile('Api').focus()
    await keyboard(' ')
    expect(search()).toHaveValue('')
    expect(barLines()).toEqual(['1× Api'])
  })

  it('does not take the key that shows a hidden screen', async () => {
    // The rest stays real, so answers arrive.
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    await openCounter(backend)
    backend.access = { ...backend.access, pinFree: true, hideAfterMinutes: 1 }
    await announce('access.changed')
    act(() => void vi.advanceTimersByTime(61_000))
    expect(screen.getByRole('alert')).toHaveTextContent('Pantalla oculta')
    fireEvent.keyDown(document.body, { key: 'l', code: 'KeyL' })
    expect(screen.queryByText('Pantalla oculta')).not.toBeInTheDocument()
    expect(search()).toHaveValue('')
    expect(search()).not.toHaveFocus()
  })
})

describe('a double click', () => {
  it('on a dish adds two', async () => {
    await openCounter(backend)
    await doubleClick(tile('Api'))
    expect(barLines()).toEqual(['2× Api'])
  })

  it('on a button of a dialog adds nothing of the dish behind it', async () => {
    await openCounter(backend)
    await doubleClick(tile('Api'))
    fireEvent.contextMenu(tile('Api'))
    await doubleClick(button('Cancelar'), () => tile('Api'))
    expect(dialogs()).toHaveLength(0)
    expect(barLines()).toEqual(['2× Api'])
  })

  it('on a button above the bar adds nothing of the dish behind it', async () => {
    await openCounter(backend)
    tap('Api')
    click('Vaciar')
    await doubleClick(button(/^Deshacer/), () => tile('Silpancho'))
    expect(barLines()).toEqual(['1× Api'])
  })
})

describe('nothing to show', () => {
  it('offers what was typed as the name of the customer', async () => {
    await openCounter(backend)
    await keyboard('Fernando')
    expect(screen.getByText('Ningún producto coincide con «Fernando».')).toBeInTheDocument()
    click('Usar «Fernando» como nombre del cliente')
    expect(customer()).toHaveValue('Fernando')
    expect(customer()).toHaveFocus()
    expect(search()).toHaveValue('')
    expect(dishes()).toEqual(['Silpancho', 'Api'])
  })

  it('does not offer a name that is too long', async () => {
    await openCounter(backend)
    fireEvent.change(search(), { target: { value: 'x'.repeat(60) } })
    click(/como nombre del cliente$/)
    expect(customer()).toHaveValue('x'.repeat(40))
  })

  it('says where to add dishes when there are none', async () => {
    await openCounter(backend)
    backend.menu = { ...backend.menu, items: [] }
    await menuChanged()
    expect(screen.getByText('Todavía no hay productos en el menú.')).toBeInTheDocument()
    expect(screen.getByText('Agréguelos en Administrar → Productos.')).toBeInTheDocument()
  })

  it('says that the menu can not be loaded, and tries again', async () => {
    backend.unreachable('GET', '/api/menu')
    await openCounter(backend)
    expect(screen.getByText('No se pudo cargar el menú.')).toBeInTheDocument()
    expect(screen.queryByText('Todavía no hay productos en el menú.')).not.toBeInTheDocument()
    backend.answer('GET', '/api/menu', () => json(200, backend.menu))
    click('Reintentar')
    await settle()
    expect(dishes()).toEqual(['Silpancho', 'Api'])
  })
})

describe('marking a dish sold out from its tile', () => {
  const PIQUE = '/api/menu/items/12/sold-out'
  const marks = () => backend.calls.filter((c) => c.path.endsWith('/sold-out')).map((c) => [c.path, c.body])
  const touch = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', x = 0) =>
    fireEvent[type](tile('Pique macho'), { pointerType: 'touch', clientX: x, clientY: 0 })

  it('asks first, needs no PIN, and gives the focus back', async () => {
    await openCounter(backend)
    openPill('Platos')
    fireEvent.contextMenu(tile('Pique macho'))
    expect(inFront().getByRole('heading')).toHaveTextContent('¿Marcar «Pique macho» como agotado?')
    expect(marks()).toEqual([])
    click('Marcar agotado')
    await settle()
    expect(marks()).toEqual([[PIQUE, { soldOut: true }]])
    expect(dialogs()).toHaveLength(0)
    expect(tile('Pique macho')).toHaveTextContent('Agotado')
    expect(said()).toContain('«Pique macho» marcado como agotado')
    await act(() => new Promise((resolve) => setTimeout(resolve)))
    expect(tile('Pique macho')).toHaveFocus()
  })

  it('makes it available again', async () => {
    await openCounter(backend)
    backend.changeItem(12, { soldOut: true })
    await menuChanged()
    openPill('Platos')
    fireEvent.contextMenu(tile('Pique macho'))
    expect(front()).toHaveTextContent('¿«Pique macho» vuelve a estar disponible?')
    click('Sí, disponible')
    await settle()
    expect(marks()).toEqual([[PIQUE, { soldOut: false }]])
    tap('Pique macho')
    expect(barLines()).toEqual(['1× Pique macho'])
  })

  it('takes it out of the bar, and says so before', async () => {
    await openCounter(backend)
    openPill('Platos')
    tap('Pique macho', 'Silpancho', 'Pique macho')
    fireEvent.contextMenu(tile('Pique macho'))
    expect(front()).toHaveTextContent('También se quitará del pedido actual (2×).')
    click('Marcar agotado')
    await settle()
    expect(barLines()).toEqual(['1× Silpancho'])
    expect(said()).toContain('«Pique macho» marcado como agotado y quitado del pedido')
  })

  it('leaves everything as it was when it is cancelled', async () => {
    await openCounter(backend)
    openPill('Platos')
    tap('Pique macho')
    fireEvent.contextMenu(tile('Pique macho'))
    await press('Escape')
    expect(dialogs()).toHaveLength(0)
    expect([marks(), barLines()]).toEqual([[], ['1× Pique macho']])
  })

  it('keeps the dialog when it fails', async () => {
    await openCounter(backend)
    openPill('Platos')
    tap('Pique macho')
    backend.unreachable('PUT', PIQUE)
    fireEvent.contextMenu(tile('Pique macho'))
    click('Marcar agotado')
    await settle()
    expect(inFront().getByRole('alert')).toHaveTextContent('No hay conexión')
    expect(barLines()).toEqual(['1× Pique macho'])
  })

  it.each([['ContextMenu', {}], ['F10', { shiftKey: true }]])('opens with the %s key', async (key, modifiers) => {
    await openCounter(backend)
    openPill('Platos')
    tile('Pique macho').focus()
    fireEvent.keyDown(tile('Pique macho'), { key, ...modifiers })
    // Webviews also send the event of a right-click for these keys.
    if (dialogs().length === 0) throw new Error('not opened')
    expect(dialogs()).toHaveLength(1)
  })

  it('opens by pressing and holding, without adding the dish', async () => {
    await openCounter(backend)
    openPill('Platos')
    vi.useFakeTimers()
    touch('pointerDown')
    act(() => void vi.advanceTimersByTime(499))
    expect(dialogs()).toHaveLength(0)
    act(() => void vi.advanceTimersByTime(1))
    expect(dialogs()).toHaveLength(1)
    // A webview can send this for the same gesture.
    fireEvent.contextMenu(tile('Pique macho'))
    expect(dialogs()).toHaveLength(1)
    touch('pointerUp')
    fireEvent.click(tile('Pique macho'), { detail: 1 })
    click('Cancelar')
    expect(barLines()).toEqual([])
    // The next tap adds it.
    touch('pointerDown')
    touch('pointerUp')
    fireEvent.click(tile('Pique macho'), { detail: 1 })
    expect(barLines()).toEqual(['1× Pique macho'])
  })

  it('does not open when the finger moves or lifts before', async () => {
    await openCounter(backend)
    openPill('Platos')
    vi.useFakeTimers()
    touch('pointerDown')
    touch('pointerMove', 11)
    act(() => void vi.advanceTimersByTime(1000))
    touch('pointerDown')
    touch('pointerUp')
    act(() => void vi.advanceTimersByTime(1000))
    expect(dialogs()).toHaveLength(0)
    touch('pointerDown')
    touch('pointerMove', 9)
    act(() => void vi.advanceTimersByTime(1000))
    expect(dialogs()).toHaveLength(1)
  })
})
