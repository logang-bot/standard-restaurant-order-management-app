import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Menu, MenuItem } from '@/lib/menu'
import { FakeBackend, json, menuItem, sampleMenu } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import {
  button, click, layOutRows, moveWithKeys, nav, openManage, renderApp, row, rows, settle, type,
} from '@/test/renderApp'

const POST = '/api/menu/items'
let backend: FakeBackend
beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
})
afterEach(() => vi.unstubAllGlobals())

async function open() {
  await renderApp(backend)
  await openManage()
}
const dialog = () => screen.queryByRole('dialog')
const inDialog = () => within(screen.getByRole('dialog'))
const toast = () => screen.getAllByRole('status').map((s) => s.textContent).join('')
const listed = () => rows().map((r) => r.querySelector('td p')?.textContent)
const filters = () =>
  within(screen.getByRole('group', { name: 'Filtrar por categoría' }))
    .getAllByRole('button')
    .map((b) => b.textContent)
const change = (id: number, changes: Partial<MenuItem>) => (menu: Menu): Menu => ({
  ...menu,
  items: menu.items.map((item) => (item.id === id ? { ...item, ...changes } : item)),
})
const event = (kind: string) =>
  act(async () => FakeSocket.latest().receive({ seq: 1, type: kind }))

describe('item list', () => {
  it('shows every detail', async () => {
    await open()
    expect(listed()).toEqual(['Silpancho', 'Pique machoOculto', 'Majadito', 'Chairo'])
    const majadito = row('Majadito')
    expect(majadito.getByText('Arroz con charque.')).toBeInTheDocument()
    expect(majadito.getByText('Platos')).toBeInTheDocument()
    expect(majadito.getByText('Bs 30,00').textContent).toBe('Bs\u00A030,00')
    expect(rows()[2]!.querySelector('[data-color]')).toHaveAttribute('data-color', 'orange')
    expect(row('Silpancho').getByRole('button', { name: 'Popular: Silpancho' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(majadito.getByRole('button', { name: 'Popular: Majadito' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(majadito.getByText('Disponible')).toBeInTheDocument()
    expect(row('Chairo').getByText('Agotado')).toBeInTheDocument()
    expect(row('Chairo').getByRole('switch')).not.toBeChecked()
  })

  it('filters by category, with how many each has', async () => {
    await open()
    expect(filters()).toEqual(['Todos4', 'Platos3', 'Sopas1', 'DesayunosOculta0'])
    click(/^Sopas/)
    expect(listed()).toEqual(['Chairo'])
    expect(button(/^Sopas/)).toHaveAttribute('aria-pressed', 'true')
    click(/^Desayunos/)
    expect(screen.getByText('No hay productos para mostrar aquí.')).toBeInTheDocument()
    click(/^Todos/)
    expect(rows()).toHaveLength(4)
  })

  it('leaves out hidden items, with counts to match', async () => {
    await open()
    const control = screen.getByRole('switch', { name: 'Mostrar ocultos' })
    expect(control).toBeChecked()
    fireEvent.click(control)
    expect(listed()).toEqual(['Silpancho', 'Majadito', 'Chairo'])
    expect(filters()).toEqual(['Todos3', 'Platos2', 'Sopas1'])
    expect(screen.getByText('3 productos')).toBeInTheDocument()
    fireEvent.click(control)
    expect(rows()).toHaveLength(4)
  })

  it('has no way to delete', async () => {
    await open()
    expect(screen.queryByRole('button', { name: /eliminar|borrar|quitar/i })).not.toBeInTheDocument()
  })

  it('asks for a category first in a new database', async () => {
    backend.menu = { ...sampleMenu(), categories: [], items: [] }
    await open()
    expect(screen.getByText('Primero cree una categoría.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /producto/ })).not.toBeInTheDocument()
    click('Ir a Categorías')
    expect(within(nav()).getByRole('button', { name: 'Categorías' })).toHaveAttribute('aria-current', 'page')
  })

  it('offers to create the first item', async () => {
    backend.menu.items = []
    await open()
    expect(screen.getByText('Todavía no hay productos.')).toBeInTheDocument()
    click('Crear el primer producto')
    expect(dialog()).toBeInTheDocument()
  })

  it('can not create an item while every category is hidden', async () => {
    backend.menu.categories = backend.menu.categories.map((c) => ({ ...c, active: false }))
    backend.menu.items = backend.menu.items.map((i) => ({ ...i, active: false }))
    await open()
    expect(button('Nuevo producto')).toBeDisabled()
    expect(screen.getByText(/Todas las categorías están ocultas/)).toBeInTheDocument()
  })

  it('offers to try again when the menu can not be loaded', async () => {
    backend.unreachable('GET', '/api/menu')
    await open()
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar el menú.')
    expect(screen.queryByText('Primero cree una categoría.')).not.toBeInTheDocument()
    backend.answer('GET', '/api/menu', () => json(200, backend.menu))
    click('Reintentar')
    await waitFor(() => expect(rows()).toHaveLength(4))
  })

  it('shows a change made in another window', async () => {
    await open()
    backend.menu = change(21, { priceCentavos: 2000 })(backend.menu)
    await event('menu.changed')
    expect(row('Chairo').getByText('Bs 20,00')).toBeInTheDocument()
  })
})

describe('switches in the list', () => {
  const cases = [
    ['Popular: Majadito', 'button', { popular: true }],
    ['Disponible hoy: Majadito', 'switch', { soldOut: true }],
  ] as const

  it.each(cases)('%s sends one request with only that', async (name, role, body) => {
    await open()
    let finish = () => {}
    backend.answer('PATCH', `${POST}/13`, () => new Promise((resolve) => {
      finish = () => resolve(json(200, { id: 13, menu: change(13, body)(backend.menu) }))
    }))
    const control = screen.getByRole(role, { name })
    fireEvent.click(control)
    fireEvent.click(control)
    await settle()
    expect(backend.writes).toEqual([{ method: 'PATCH', path: `${POST}/13`, body }])
    await act(async () => finish())
    if (role === 'button') expect(control).toHaveAttribute('aria-pressed', 'true')
    else expect(row('Majadito').getByText('Agotado')).toBeInTheDocument()
  })

  it.each(cases)('%s keeps its state when it fails', async (name, role) => {
    await open()
    backend.unreachable('PATCH', `${POST}/13`)
    const control = screen.getByRole(role, { name })
    fireEvent.click(control)
    expect(await screen.findByRole('alert')).toHaveTextContent('No hay conexión')
    if (role === 'button') expect(control).toHaveAttribute('aria-pressed', 'false')
    else expect(control).toBeChecked()
    // And it can be tried again.
    fireEvent.click(control)
    await settle()
    expect(backend.writes).toHaveLength(2)
  })

  it('Agotado becomes Disponible when the business day starts', async () => {
    await open()
    expect(row('Chairo').getByText('Agotado')).toBeInTheDocument()
    backend.menu = { ...change(21, { soldOut: false })(backend.menu), businessDay: '2026-12-21' }
    await event('business_day.changed')
    expect(row('Chairo').getByText('Disponible')).toBeInTheDocument()
  })
})

describe('item form', () => {
  const name = () => screen.getByLabelText('Nombre')
  const price = () => screen.getByLabelText('Precio')
  const radio = (label: string) => inDialog().getByRole('radio', { name: label })
  const toggle = (label: string) => fireEvent.click(inDialog().getByRole('switch', { name: label }))

  it('creates an item in the filtered category', async () => {
    await open()
    click(/^Sopas/)
    click('Nuevo producto')
    expect(name()).toHaveFocus()
    expect(radio('Sopas')).toBeChecked()
    expect(inDialog().queryByRole('radio', { name: /Desayunos/ })).not.toBeInTheDocument()
    expect(inDialog().queryByRole('switch', { name: 'Visible en el menú' })).not.toBeInTheDocument()
    type('Nombre', ' Sopa de maní ')
    type('Precio', '15')
    backend.acceptMenu('POST', POST, 22, (menu) => ({
      ...menu,
      items: [...menu.items, menuItem(22, 2, 'Sopa de maní')],
    }))
    click('Agregar al menú')
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
    expect(backend.writes).toEqual([
      {
        method: 'POST',
        path: POST,
        body: {
          name: 'Sopa de maní', categoryId: 2, priceCentavos: 1500, description: '', shortName: '',
          popular: false, soldOut: false,
        },
      },
    ])
    expect(listed()).toEqual(['Chairo', 'Sopa de maní'])
    expect(toast()).toBe('«Sopa de maní» agregado al menú')
  })

  it('sends every detail of a new item', async () => {
    await open()
    click('Nuevo producto')
    expect(radio('Platos')).toBeChecked()
    type('Nombre', 'Chairo especial')
    fireEvent.click(radio('Sopas'))
    type('Precio', 'Bs 1.234,50')
    type(/^Descripción/, 'Con chuño.')
    type(/^Nombre corto/, 'Chairo esp.')
    toggle('Mostrar en Populares')
    toggle('Disponible hoy')
    backend.acceptMenu('POST', POST, 22, (menu) => menu)
    click('Agregar al menú')
    await settle()
    expect(backend.writes[0]!.body).toEqual({
      name: 'Chairo especial', categoryId: 2, priceCentavos: 123450, description: 'Con chuño.',
      shortName: 'Chairo esp.', popular: true, soldOut: true,
    })
  })

  it('brings a new item of another category into view', async () => {
    const scrolled: Element[] = []
    const scroll = vi
      .spyOn(Element.prototype, 'scrollIntoView')
      .mockImplementation(function (this: Element) {
        scrolled.push(this)
      })
    await open()
    click(/^Sopas/)
    click('Nuevo producto')
    fireEvent.click(radio('Platos'))
    type('Nombre', 'Fricasé')
    type('Precio', '40')
    backend.acceptMenu('POST', POST, 14, (menu) => ({
      ...menu,
      items: [...menu.items, menuItem(14, 1, 'Fricasé')],
    }))
    click('Agregar al menú')
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
    expect(button(/^Platos/)).toHaveAttribute('aria-pressed', 'true')
    const created = rows().at(-1)!
    expect(within(created).getByText('Fricasé')).toBeInTheDocument()
    expect(created).toHaveClass('animate-locate')
    expect(scrolled).toContain(created)
    scroll.mockRestore()
  })

  it('shows everything missing and goes to the first', async () => {
    await open()
    click('Nuevo producto')
    click('Agregar al menú')
    expect(name()).toHaveAccessibleDescription('Escriba el nombre del producto.')
    expect(price()).toHaveAccessibleDescription(/Escriba un precio de 0,01 a 99\.999,99/)
    expect(name()).toHaveFocus()
    type('Nombre', 'Flan')
    expect(price()).toBeInvalid()
    click('Agregar al menú')
    expect(price()).toHaveFocus()
    expect(backend.writes).toEqual([])
  })

  it.each(['0', '-5', '12,345', '1,2,3', 'doce', '100000'])('refuses the price %s', async (text) => {
    await open()
    click('Nuevo producto')
    type('Nombre', 'Flan')
    type('Precio', text)
    fireEvent.blur(price())
    expect(price()).toHaveValue(text)
    click('Agregar al menú')
    expect(price()).toBeInvalid()
    expect(backend.writes).toEqual([])
  })

  it('shows the amount understood when leaving the price', async () => {
    await open()
    click('Nuevo producto')
    type('Precio', '12,5')
    fireEvent.blur(price())
    expect(price()).toHaveValue('12,50')
    type('Precio', '1.234')
    fireEvent.blur(price())
    expect(price()).toHaveValue('1.234,00')
  })

  it.each([
    ['the price', () => type('Precio', '31'), { priceCentavos: 3100 }, '«Majadito» guardado'],
    ['the description', () => type(/^Descripción/, ''), { description: '' }, '«Majadito» guardado'],
    ['the category', () => fireEvent.click(radio('Sopas')), { categoryId: 2 }, '«Majadito» guardado'],
    ['availability', () => toggle('Disponible hoy'), { soldOut: true }, '«Majadito» guardado'],
    [
      'visibility',
      () => toggle('Visible en el menú'),
      { active: false },
      '«Majadito» ya no aparece en el menú',
    ],
  ])('sends only %s when only that was edited', async (_, edit, body, message) => {
    await open()
    click('Editar Majadito')
    expect(price()).toHaveValue('30,00')
    edit()
    backend.acceptMenu('PATCH', `${POST}/13`, 13, change(13, body))
    click('Guardar cambios')
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
    expect(backend.writes).toEqual([{ method: 'PATCH', path: `${POST}/13`, body }])
    expect(toast()).toBe(message)
  })

  it('offers the hidden category an item is in', async () => {
    backend.menu = change(12, { categoryId: 3 })(backend.menu)
    await open()
    click('Editar Pique macho')
    expect(radio('Desayunos (Oculta)')).toBeChecked()
  })

  it('shows a taken name at the name, with everything kept', async () => {
    await open()
    click('Editar Majadito')
    type('Nombre', 'silpancho')
    type('Precio', '31')
    backend.refuse('PATCH', `${POST}/13`, 409, 'item_name_taken')
    click('Guardar cambios')
    await settle()
    expect(name()).toBeInvalid()
    expect(name()).toHaveAccessibleDescription('Ya existe un producto con ese nombre en la categoría.')
    expect(name()).toHaveFocus()
    expect(name()).toHaveValue('silpancho')
    expect(price()).toHaveValue('31')
  })

  it('shows a hidden category at the category or at the visibility', async () => {
    backend.menu = change(12, { categoryId: 3 })(backend.menu)
    await open()
    backend.refuse('PATCH', `${POST}/12`, 409, 'category_hidden')
    click('Editar Pique macho')
    toggle('Visible en el menú')
    click('Guardar cambios')
    await settle()
    expect(inDialog().getByRole('alert')).toHaveTextContent('La categoría está oculta.')
    expect(inDialog().getByRole('switch', { name: 'Visible en el menú' })).toHaveFocus()
    click('Cancelar')

    backend.refuse('POST', POST, 409, 'category_hidden')
    click('Nuevo producto')
    type('Nombre', 'Api')
    type('Precio', '6,50')
    click('Agregar al menú')
    await settle()
    expect(inDialog().getByRole('alert')).toHaveTextContent('La categoría está oculta.')
    expect(radio('Platos')).toHaveFocus()
    expect(name()).toHaveValue('Api')
  })

  it('shows any other failure in the form', async () => {
    await open()
    click('Editar Majadito')
    type('Precio', '31')
    backend.refuse('PATCH', `${POST}/13`, 404, 'menu_entry_not_found')
    click('Guardar cambios')
    await settle()
    expect(inDialog().getByRole('alert')).toHaveTextContent('ya no existe')
    expect(button('Guardar cambios')).toHaveFocus()
  })

  it('keeps the typed text when the menu changes, and sends only the edits', async () => {
    await open()
    click('Editar Chairo')
    type('Precio', '19')
    // Meanwhile: renamed in another window, and a new day ended the mark.
    backend.menu = change(21, { name: 'Chairo paceño', soldOut: false })(backend.menu)
    await event('menu.changed')
    await event('business_day.changed')
    expect(price()).toHaveValue('19')
    expect(name()).toHaveValue('Chairo')
    backend.acceptMenu('PATCH', `${POST}/21`, 21, change(21, { priceCentavos: 1900 }))
    click('Guardar cambios')
    await settle()
    expect(backend.writes).toEqual([
      { method: 'PATCH', path: `${POST}/21`, body: { priceCentavos: 1900 } },
    ])
  })

  it('creates one item on a double click', async () => {
    await open()
    click('Nuevo producto')
    type('Nombre', 'Flan')
    type('Precio', '9')
    backend.acceptMenu('POST', POST, 22, (menu) => menu)
    const form = button('Agregar al menú').closest('form')!
    act(() => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    await settle()
    expect(backend.writes).toHaveLength(1)
  })
})

describe('item order', () => {
  let undo: () => void
  beforeEach(() => {
    undo = layOutRows()
    // A, B (hidden), C, D, as in the spec.
    backend.menu.items = [
      menuItem(1, 1, 'A'),
      menuItem(2, 1, 'B', { active: false }),
      menuItem(3, 1, 'C'),
      menuItem(4, 1, 'D'),
      menuItem(21, 2, 'Chairo'),
    ]
  })
  afterEach(() => undo())

  it('has no handles in Todos, and says why', async () => {
    await open()
    expect(screen.queryByRole('button', { name: /^Mover/ })).not.toBeInTheDocument()
    expect(screen.getByText('Para cambiar el orden, elija una categoría.')).toBeInTheDocument()
    click(/^Platos/)
    expect(screen.getAllByRole('button', { name: /^Mover/ })).toHaveLength(4)
    expect(screen.queryByText('Para cambiar el orden, elija una categoría.')).not.toBeInTheDocument()
  })

  it.each([
    ['first', 'C', -2, 3, 1],
    ['in the middle', 'A', 1, 1, 3],
    ['last', 'A', 3, 1, null],
  ])('moves an item %s', async (_, which, steps, id, beforeId) => {
    await open()
    click(/^Platos/)
    backend.acceptMenu('POST', `${POST}/${id}/move`, id, (menu) => menu)
    await moveWithKeys(which, steps)
    expect(backend.writes).toEqual([{ method: 'POST', path: `${POST}/${id}/move`, body: { beforeId } }])
  })

  it('moves next to the item it was dropped by when hidden ones are left out', async () => {
    await open()
    click(/^Platos/)
    fireEvent.click(screen.getByRole('switch', { name: 'Mostrar ocultos' }))
    expect(listed()).toEqual(['A', 'C', 'D'])
    backend.acceptMenu('POST', `${POST}/4/move`, 4, (menu) => {
      const [a, b, c, d, x] = menu.items
      return { ...menu, items: [a!, b!, d!, c!, x!] }
    })
    await moveWithKeys('D', -1)
    expect(backend.writes).toEqual([{ method: 'POST', path: `${POST}/4/move`, body: { beforeId: 3 } }])
    await waitFor(() => expect(listed()).toEqual(['A', 'D', 'C']))
  })

  it('goes back with an alert when it can not be saved', async () => {
    await open()
    click(/^Platos/)
    backend.unreachable('POST', `${POST}/4/move`)
    await moveWithKeys('D', -1)
    expect(await screen.findByRole('alert')).toHaveTextContent('No hay conexión')
    expect(listed()).toEqual(['A', 'BOculto', 'C', 'D'])
  })

  it('saves nothing after Esc', async () => {
    await open()
    click(/^Platos/)
    await moveWithKeys('D', -1, 'Escape')
    expect(backend.writes).toEqual([])
    expect(listed()).toEqual(['A', 'BOculto', 'C', 'D'])
  })
})
