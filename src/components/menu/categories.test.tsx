import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CATEGORY_COLORS } from '@/lib/menu'
import { FakeBackend, category, json, sampleMenu } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import {
  button, click, goTo, layOutRows, moveWithKeys, openManage, renderApp, row, rows, settle, type,
} from '@/test/renderApp'

const POST = '/api/menu/categories'
let backend: FakeBackend
beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
})
afterEach(() => vi.unstubAllGlobals())

async function open() {
  await renderApp(backend)
  await openManage()
  goTo('Categorías')
}
const dialog = () => screen.queryByRole('dialog')
const inDialog = () => within(screen.getByRole('dialog'))
const toast = () => screen.getAllByRole('status').map((s) => s.textContent).join('')
const name = () => screen.getByLabelText('Nombre')

describe('category list', () => {
  it('shows colour, name, number of items and the Oculta tag', async () => {
    await open()
    expect(rows()).toHaveLength(3)
    expect(row('Platos').getByText('3 productos')).toBeInTheDocument()
    expect(rows()[0]!.querySelector('[data-color]')).toHaveAttribute('data-color', 'orange')
    expect(row('Sopas').getByText('1 producto')).toBeInTheDocument()
    expect(row('Sopas').queryByText('Oculta')).not.toBeInTheDocument()
    expect(row('Desayunos').getByText('Oculta')).toBeInTheDocument()
  })

  it('says what to do when there is none', async () => {
    backend.menu = { ...sampleMenu(), categories: [], items: [] }
    await open()
    expect(screen.getByText('Todavía no hay categorías.')).toBeInTheDocument()
    click('Nueva categoría')
    expect(dialog()).toBeInTheDocument()
  })

  it('offers to try again when the menu can not be loaded', async () => {
    backend.unreachable('GET', '/api/menu')
    await open()
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar el menú.')
    expect(screen.queryByText('Todavía no hay categorías.')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Nueva categoría' })).not.toBeInTheDocument()
    backend.answer('GET', '/api/menu', () => json(200, backend.menu))
    click('Reintentar')
    await waitFor(() => expect(rows()).toHaveLength(3))
  })
})

describe('category form', () => {
  it('gives the focus back to what opened it', async () => {
    await open()
    act(() => button('Nueva categoría').focus())
    click('Nueva categoría')
    expect(name()).toHaveFocus()
    click('Cancelar')
    await waitFor(() => expect(button('Nueva categoría')).toHaveFocus())
  })

  it('creates a category with an unused colour suggested', async () => {
    await open()
    click('Nueva categoría')
    expect(name()).toHaveFocus()
    expect(inDialog().getAllByRole('radio')).toHaveLength(CATEGORY_COLORS.length)
    expect(inDialog().getByRole('radio', { name: 'Café' })).toBeChecked()
    expect(inDialog().queryByRole('switch')).not.toBeInTheDocument()

    type('Nombre', '  Postres ')
    fireEvent.click(inDialog().getByRole('radio', { name: 'Rosado' }))
    const preview = screen.getByTestId('category-preview')
    expect(preview).toHaveTextContent('Postres')
    expect(preview.querySelector('[data-color]')).toHaveAttribute('data-color', 'pink')

    backend.acceptMenu('POST', POST, 4, (menu) => ({
      ...menu,
      categories: [...menu.categories, category(4, 'Postres', { color: 'pink' })],
    }))
    click('Crear categoría')
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
    expect(backend.writes).toEqual([
      { method: 'POST', path: POST, body: { name: 'Postres', color: 'pink' } },
    ])
    expect(within(rows()[3]!).getByText('Postres')).toBeInTheDocument()
    expect(rows()[3]).toHaveClass('animate-locate')
    expect(toast()).toBe('Categoría «Postres» creada')
  })

  it('suggests some colour when all are used', async () => {
    backend.menu.categories = CATEGORY_COLORS.map((color, i) => category(i + 1, color, { color }))
    await open()
    click('Nueva categoría')
    expect(inDialog().getByRole('radio', { name: 'Naranja' })).toBeChecked()
  })

  it.each([
    ['the name', () => type('Nombre', 'Segundos'), { name: 'Segundos' }, 'Categoría «Segundos» guardada'],
    [
      'the colour',
      () => fireEvent.click(inDialog().getByRole('radio', { name: 'Azul' })),
      { color: 'blue' },
      'Categoría «Platos» guardada',
    ],
    [
      'the visibility',
      () => fireEvent.click(inDialog().getByRole('switch', { name: 'Visible en el menú' })),
      { active: false },
      'Categoría «Platos» oculta',
    ],
  ])('sends only %s when only that was edited', async (_, edit, body, message) => {
    await open()
    click('Editar Platos')
    expect(name()).toHaveValue('Platos')
    edit()
    backend.acceptMenu('PATCH', `${POST}/1`, 1, (menu) => menu)
    click('Guardar cambios')
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
    expect(backend.writes).toEqual([{ method: 'PATCH', path: `${POST}/1`, body }])
    expect(toast()).toBe(message)
  })

  it('sends nothing when nothing was edited', async () => {
    await open()
    click('Editar Platos')
    click('Guardar cambios')
    expect(dialog()).not.toBeInTheDocument()
    expect(backend.writes).toEqual([])
  })

  it('asks for the name', async () => {
    await open()
    click('Nueva categoría')
    type('Nombre', '   ')
    click('Crear categoría')
    expect(name()).toHaveAccessibleDescription('Escriba el nombre de la categoría.')
    expect(name()).toBeInvalid()
    expect(name()).toHaveFocus()
    expect(backend.writes).toEqual([])
    type('Nombre', 'S')
    expect(name()).toBeValid()
  })

  it('shows a taken name at the field and keeps the text', async () => {
    await open()
    click('Nueva categoría')
    type('Nombre', 'SOPAS')
    backend.refuse('POST', POST, 409, 'category_name_taken')
    click('Crear categoría')
    await settle()
    expect(name()).toBeInvalid()
    expect(name()).toHaveAccessibleDescription('Ya existe una categoría con ese nombre.')
    expect(name()).toHaveValue('SOPAS')
    expect(name()).toHaveFocus()
    expect(button('Crear categoría')).toBeEnabled()
  })

  it('explains why a category with visible items can not be hidden', async () => {
    await open()
    click('Editar Platos')
    const visible = inDialog().getByRole('switch', { name: 'Visible en el menú' })
    fireEvent.click(visible)
    backend.refuse('PATCH', `${POST}/1`, 409, 'category_has_visible_items')
    click('Guardar cambios')
    await settle()
    expect(inDialog().getByRole('alert')).toHaveTextContent(
      'La categoría tiene productos visibles. Primero muévalos a otra categoría u ocúltelos.',
    )
    expect(visible).toHaveFocus()
    click('Cancelar')
    expect(row('Platos').queryByText('Oculta')).not.toBeInTheDocument()
  })

  it('shows any other failure in the form', async () => {
    await open()
    click('Nueva categoría')
    type('Nombre', 'Postres')
    backend.unreachable('POST', POST)
    click('Crear categoría')
    expect(await inDialog().findByRole('alert')).toHaveTextContent('No hay conexión')
    expect(name()).toHaveValue('Postres')
  })

  it('stays open when clicking outside', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    await open()
    click('Nueva categoría')
    type('Nombre', 'Postres')
    await user.click(document.querySelector('[data-slot="dialog-overlay"]')!)
    expect(name()).toHaveValue('Postres')
  })

  it.each(['Cancelar', 'Esc'])('closes with %s and sends nothing', async (way) => {
    await open()
    click('Nueva categoría')
    type('Nombre', 'Postres')
    if (way === 'Esc') fireEvent.keyDown(name(), { key: 'Escape' })
    else click('Cancelar')
    expect(dialog()).not.toBeInTheDocument()
    expect(backend.writes).toEqual([])
  })

  it('sends one request however fast the clicks are', async () => {
    await open()
    click('Nueva categoría')
    type('Nombre', 'Postres')
    let finish = () => {}
    backend.answer('POST', POST, () => new Promise((resolve) => {
      finish = () => resolve(json(201, { id: 4, menu: backend.menu }))
    }))
    const form = button('Crear categoría').closest('form')!
    // In one batch, so the second comes before the button is disabled.
    act(() => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    expect(button('Crear categoría')).toBeDisabled()
    expect(button('Crear categoría')).toHaveAttribute('aria-busy', 'true')
    await settle()
    expect(backend.writes).toHaveLength(1)
    await act(async () => finish())
    expect(dialog()).not.toBeInTheDocument()
  })
})

describe('category order', () => {
  let undo: () => void
  beforeEach(() => {
    undo = layOutRows()
  })
  afterEach(() => undo())
  const order = () => rows().map((r) => r.querySelector('[data-color]')?.nextSibling?.textContent)

  it.each([
    ['Sopas', -1, 2, 1, ['Sopas', 'Platos', 'DesayunosOculta']],
    ['Platos', 1, 1, 3, ['Sopas', 'Platos', 'DesayunosOculta']],
    ['Platos', 2, 1, null, ['Sopas', 'DesayunosOculta', 'Platos']],
  ])('moves %s by %i', async (which, steps, id, beforeId, expected) => {
    await open()
    backend.acceptMenu('POST', `${POST}/${id}/move`, id, (menu) => {
      const moving = menu.categories.find((c) => c.id === id)!
      const rest = menu.categories.filter((c) => c.id !== id)
      rest.splice(beforeId ? rest.findIndex((c) => c.id === beforeId) : rest.length, 0, moving)
      return { ...menu, categories: rest }
    })
    await moveWithKeys(which, steps)
    expect(backend.writes).toEqual([
      { method: 'POST', path: `${POST}/${id}/move`, body: { beforeId } },
    ])
    await waitFor(() => expect(order()).toEqual(expected))
  })

  it('goes back with an alert when it can not be saved', async () => {
    await open()
    backend.unreachable('POST', `${POST}/2/move`)
    await moveWithKeys('Sopas', -1)
    expect(await screen.findByRole('alert')).toHaveTextContent('No hay conexión')
    expect(order()).toEqual(['Platos', 'Sopas', 'DesayunosOculta'])
  })
})
