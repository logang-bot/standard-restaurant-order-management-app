import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Switch } from './switch'
import { Textarea } from './textarea'
import { TOAST_MS, ToastProvider, useToast } from './toast'

describe('Switch', () => {
  it('works with Space and with its label, and reports its state', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <label>
        <Switch onCheckedChange={onChange} />
        Disponible
      </label>,
    )
    const control = screen.getByRole('switch', { name: 'Disponible' })
    expect(control).not.toBeChecked()
    await user.tab()
    expect(control).toHaveFocus()
    await user.keyboard(' ')
    expect(control).toBeChecked()
    await user.click(screen.getByText('Disponible'))
    expect(control).not.toBeChecked()
    expect(onChange.mock.calls).toEqual([[true], [false]])
  })
})

describe('Textarea', () => {
  it('takes text and shows it is invalid', () => {
    render(<Textarea aria-label="Descripción" aria-invalid />)
    const field = screen.getByRole('textbox', { name: 'Descripción' })
    fireEvent.change(field, { target: { value: 'Con ají' } })
    expect(field).toHaveValue('Con ají')
    expect(field).toBeInvalid()
  })
})

function Buttons() {
  const { showDone, showError } = useToast()
  return (
    <>
      <button onClick={() => showDone('Guardado')}>bien</button>
      <button onClick={() => showDone('Otra vez')}>otra</button>
      <button onClick={() => showError('No se pudo')}>mal</button>
    </>
  )
}

describe('Toast', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    render(
      <ToastProvider>
        <Buttons />
      </ToastProvider>,
    )
  })
  afterEach(() => {
    vi.useRealTimers()
  })
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

  it('confirms as a status that goes away', () => {
    click('bien')
    expect(screen.getByRole('status')).toHaveTextContent('Guardado')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    wait(TOAST_MS - 1)
    expect(screen.getByRole('status')).toHaveTextContent('Guardado')
    wait(1)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('shows a failure as an alert until it is closed', () => {
    click('mal')
    wait(60_000)
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo')
    click('Cerrar')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('replaces the old message, with its own time', () => {
    click('bien')
    wait(TOAST_MS - 100)
    click('otra')
    wait(TOAST_MS - 100)
    expect(screen.getByRole('status')).toHaveTextContent(/^Otra vez$/)
    click('mal')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    wait(TOAST_MS)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    click('bien')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
