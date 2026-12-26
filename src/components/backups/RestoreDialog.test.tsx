import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DEC_18 } from '@/test/fakeBackend'
import { RestoreDialog } from './RestoreDialog'

const text = (noData: boolean) => {
  render(<RestoreDialog backup={DEC_18} noData={noData} onCancel={() => {}} onConfirm={() => {}} />)
  return screen.getByRole('dialog')
}

describe('RestoreDialog', () => {
  it('over data, says what is replaced and saved first', () => {
    const dialog = text(false)
    expect(dialog).toHaveTextContent('18 dic, 14:30')
    expect(dialog).toHaveTextContent('Los datos actuales se reemplazarán')
    expect(dialog).toHaveTextContent('los empleados, los PIN, los ajustes de PIN y el código de recuperación')
    expect(dialog).toHaveTextContent('Antes de restaurar')
    expect(dialog).toHaveTextContent('se reiniciará')
    expect(dialog).not.toHaveTextContent('hará falta')
  })

  it('without data, says which PIN will be needed and nothing about current data', () => {
    const dialog = text(true)
    expect(dialog).toHaveTextContent('18 dic, 14:30')
    expect(dialog).toHaveTextContent('hará falta el PIN de un encargado de esa copia, o su código de recuperación')
    expect(dialog).toHaveTextContent('se reiniciará')
    expect(dialog).not.toHaveTextContent('datos actuales')
    expect(dialog).not.toHaveTextContent('reemplaz')
    expect(dialog).not.toHaveTextContent('Antes de restaurar')
  })
})
