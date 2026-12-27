import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, MANAGER_PIN } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { announce } from '@/test/orderView'
import { front, goTo, openManage, press, renderApp, settle, type } from '@/test/renderApp'

const PATH = '/api/restaurant'
let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
  backend.ticketOptions = { header: 'Av. Arce 1234\nTel. 2 241 5566', footer: 'Gracias', paperMm: 58 }
})
afterEach(() => vi.unstubAllGlobals())

async function open() {
  await renderApp(backend)
  await openManage()
  goTo('Ajustes')
  await settle()
}
const form = () => within(screen.getByRole('form', { name: 'Ticket' }))
const header = () => form().getByLabelText<HTMLTextAreaElement>(/^Encabezado/)
const footer = () => form().getByLabelText<HTMLTextAreaElement>(/^Pie/)
const paper = () => form().getAllByRole<HTMLInputElement>('radio').find((radio) => radio.checked)?.parentElement?.textContent
const write = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } })
const save = async () => {
  fireEvent.click(form().getByRole('button', { name: 'Guardar' }))
  await settle()
}
const said = () => screen.getAllByRole('status').map((status) => status.textContent).join('')

describe('Ajustes → Ticket', () => {
  it('shows what is saved, right after the name of the restaurant', async () => {
    await open()
    expect([header().value, footer().value, paper()]).toEqual(['Av. Arce 1234\nTel. 2 241 5566', 'Gracias', '58 mm'])
    // Or the page would be taller than the window: each hidden input is placed
    // from the nearest positioned element.
    expect(form().getAllByRole('radio').every((radio) => radio.parentElement!.className.includes('relative'))).toBe(true)
    expect(screen.getAllByRole('form').map((f) => f.querySelector('h3')!.textContent).slice(0, 2)).toEqual(['Restaurante', 'Ticket'])
  })

  it('is saved with one request, without the spaces around the texts', async () => {
    await open()
    write(header(), '  Av. Arce 1234  \n\nTel. 2 \n')
    write(footer(), '   ')
    fireEvent.click(form().getByLabelText('80 mm'))
    await save()
    const ticket = { header: 'Av. Arce 1234\n\nTel. 2', footer: '', paperMm: 80 }
    expect(backend.writes).toEqual([{ method: 'PUT', path: PATH, body: { ticket } }])
    expect(said()).toContain('Cambios del ticket guardados')
    expect([header().value, footer().value, paper()]).toEqual([ticket.header, '', '80 mm'])
  })

  it.each([
    ['Encabezado', header, 'ñ'.repeat(201)],
    ['Pie', footer, '1\n2\n3\n4\n5\n6'],
  ])('is refused at %s when it is too long, and can be corrected', async (_name, field, text) => {
    await open()
    write(field(), text)
    await save()
    expect(backend.writes).toEqual([])
    expect(field()).toHaveAccessibleDescription('Escriba hasta 5 líneas y 200 caracteres.')
    expect(field()).toBeInvalid()
    expect(field()).toHaveFocus()
    expect(field()).toHaveValue(text)
    write(field(), `${'🍔'.repeat(192)}\n2\n3\n4\n5\n\n`)
    expect(field()).toBeValid()
    await save()
    expect(backend.writes).toHaveLength(1)
  })

  it('leaves an unsaved name of the restaurant as it is', async () => {
    await open()
    type('Nombre del restaurante', 'Sabor')
    write(footer(), 'Vuelva pronto')
    await save()
    expect(backend.restaurant.name).toBe('Pensión Doña Rosa')
    expect(screen.getByLabelText('Nombre del restaurante')).toHaveValue('Sabor')
  })

  it('keeps what was typed when it can not be saved', async () => {
    await open()
    write(footer(), 'Vuelva pronto')
    backend.refuse('PUT', PATH, 500, 'internal')
    await save()
    expect(form().getByRole('alert')).toHaveTextContent('Ocurrió un error interno. Intente de nuevo.')
    expect(footer()).toHaveValue('Vuelva pronto')
    backend.accept('PUT', PATH)
    await save()
    expect(backend.ticketOptions.footer).toBe('Vuelva pronto')
  })

  it('asks for the PIN when Administrar is locked, and stays as typed', async () => {
    await open()
    write(footer(), 'Vuelva pronto')
    backend.refuse('PUT', PATH, 403, 'manage_locked')
    await save()
    expect(front()).toHaveTextContent('PIN de encargado')
    backend.accept('PUT', PATH)
    await press(MANAGER_PIN)
    expect(footer()).toHaveValue('Vuelva pronto')
    await save()
    expect(backend.ticketOptions.footer).toBe('Vuelva pronto')
  })

  it('shows a change from another window, but not over what is half-typed', async () => {
    await open()
    backend.ticketOptions = { header: 'Otra calle', footer: 'Gracias', paperMm: 80 }
    await announce('restaurant.changed')
    expect([header().value, paper()]).toEqual(['Otra calle', '80 mm'])
    write(footer(), 'Vuelva pronto')
    backend.ticketOptions = { header: 'Tercera calle', footer: 'Chau', paperMm: 58 }
    await announce('restaurant.changed')
    expect([header().value, footer().value, paper()]).toEqual(['Tercera calle', 'Vuelva pronto', '58 mm'])
  })
})
