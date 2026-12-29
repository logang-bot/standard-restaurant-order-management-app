import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from '@/components/settings/ConfirmDialog'
import { Button } from './button'
import { FieldError } from './form'
import { FormDialog } from './form-dialog'

const settle = () => act(async () => {})

/** *Borrar* opens a question about it. */
function Question({ onConfirm }: { onConfirm: () => Promise<void> }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}>Borrar</Button>
      {open && (
        <ConfirmDialog title="¿Borrar todo?" action="Sí, borrar" onConfirm={onConfirm} onClose={() => setOpen(false)}>
          <p>No se puede deshacer.</p>
        </ConfirmDialog>
      )}
    </>
  )
}

async function ask(onConfirm = vi.fn(() => Promise.resolve())) {
  const user = userEvent.setup()
  render(<Question onConfirm={onConfirm} />)
  await user.click(screen.getByRole('button', { name: 'Borrar' }))
  return { user, onConfirm }
}
const button = (name: string) => screen.getByRole('button', { name })
const names = () => within(screen.getByRole('dialog')).getAllByRole('button').map((b) => b.textContent)

describe('a question', () => {
  it('has the main button first, and Tab goes through them as they are seen', async () => {
    const { user } = await ask()
    expect(names()).toEqual(['Sí, borrar', 'Cancelar', 'Cerrar'])
    button('Sí, borrar').focus()
    await user.tab()
    expect(button('Cancelar')).toHaveFocus()
    await user.tab()
    expect(button('Cerrar')).toHaveFocus()
    await user.tab()
    expect(button('Sí, borrar')).toHaveFocus()
  })

  it('opens on Cancelar, so Enter does nothing by accident', async () => {
    const { user, onConfirm } = await ask()
    expect(button('Cancelar')).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onConfirm).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('gives the focus back with Esc', async () => {
    const { user } = await ask()
    await user.keyboard('{Escape}')
    await settle()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(button('Borrar')).toHaveFocus()
  })

  it('has a small description, and never a small error', async () => {
    await ask(vi.fn(() => Promise.reject(new Error('no'))))
    expect(screen.getByText('No se puede deshacer.').closest('[data-slot="dialog-description"]')).toHaveClass('text-sm')
    fireEvent.click(button('Sí, borrar'))
    await settle()
    const error = screen.getByRole('alert')
    expect(error.closest('.text-sm, .text-xs, .text-note')).toBeNull()
  })
})

describe('a form in a dialog', () => {
  const form = { current: null }
  const show = (saving = false) =>
    render(
      <FormDialog title="Nueva mesa" submitLabel="Crear mesa" form={form} saving={saving} error="No se pudo guardar." onSubmit={() => {}} onClose={() => {}}>
        <input aria-label="Nombre" />
        <FieldError>Falta el nombre</FieldError>
      </FormDialog>,
    )

  it('opens on its first field, and has its main button first', () => {
    show()
    expect(screen.getByLabelText('Nombre')).toHaveFocus()
    expect(names()).toEqual(['Crear mesa', 'Cancelar', 'Cerrar'])
  })

  it('shows its errors at the size of the rest of the text', () => {
    show()
    for (const error of screen.getAllByRole('alert')) {
      expect(error.closest('.text-sm, .text-xs, .text-note')).toBeNull()
    }
  })
})
