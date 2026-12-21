import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Button } from './button'

describe('shadcn Button', () => {
  it('renders with the default variant classes', () => {
    render(<Button>Probar</Button>)
    const button = screen.getByRole('button', { name: 'Probar' })
    expect(button).toBeInTheDocument()
    expect(button.className).toContain('bg-primary')
  })
})
