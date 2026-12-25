import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Button } from './button'
import { Input } from './input'
import { Label } from './label'

const focusClasses = (element: HTMLElement) =>
  [...element.classList].filter((name) => name.startsWith('focus')).sort()

describe('shared controls', () => {
  it('a button renders with the default variant classes', () => {
    render(<Button>Probar</Button>)
    expect(screen.getByRole('button', { name: 'Probar' })).toHaveClass('bg-primary')
  })

  it('show the same focus ring, destructive buttons included', () => {
    render(
      <>
        <Button>Guardar</Button>
        <Button variant="destructive">Restaurar</Button>
        <Input />
      </>,
    )
    const ring = focusClasses(screen.getByRole('button', { name: 'Guardar' }))
    expect(ring).toContain('focus-visible:outline-ring')
    expect(focusClasses(screen.getByRole('button', { name: 'Restaurar' }))).toEqual(ring)
    expect(focusClasses(screen.getByRole('textbox'))).toEqual(ring)
  })

  it('use 16px text', () => {
    render(
      <>
        <Button size="lg">Guardar</Button>
        <Label htmlFor="name">Nombre</Label>
        <Input id="name" />
      </>,
    )
    for (const element of [
      screen.getByRole('button'),
      screen.getByText('Nombre'),
      screen.getByRole('textbox'),
    ]) {
      expect(element).toHaveClass('text-base')
      expect(element.className).not.toMatch(/\btext-(?:xs|sm)\b/)
    }
  })
})
