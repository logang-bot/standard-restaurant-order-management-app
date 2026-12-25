import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { ThemeToggle } from './ThemeToggle'

afterEach(() => {
  localStorage.clear()
  document.documentElement.className = ''
})

it('switches the theme and its label, both ways', () => {
  render(<ThemeToggle />)
  fireEvent.click(screen.getByRole('button', { name: 'Usar tema oscuro' }))
  expect(document.documentElement).toHaveClass('dark')
  fireEvent.click(screen.getByRole('button', { name: 'Usar tema claro' }))
  expect(document.documentElement).not.toHaveClass('dark')
  expect(screen.getByRole('button', { name: 'Usar tema oscuro' })).toBeInTheDocument()
})
