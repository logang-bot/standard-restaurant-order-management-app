import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { SoldDish } from '@/lib/sales'
import { soldCategory, soldDish } from '@/test/fakeSales'
import { DishTable } from './DishTable'

const CATEGORIES = [soldCategory(1, 'Platos'), soldCategory(3, 'Bebidas', { color: 'blue' })]
const API = soldDish(31, 'Api', { categoryId: 3, quantity: 20, totalCentavos: 10_000 })
const PIQUE = soldDish(12, 'Pique macho', { quantity: 5, totalCentavos: 40_000 })
const many = (count: number) => Array.from({ length: count }, (_, i) => soldDish(i + 1, `Plato ${i + 1}`, { quantity: 100 - i }))

const table = (dishes: SoldDish[]) => <DishTable dishes={dishes} categories={CATEGORIES} />
const rows = () => within(screen.getByRole('table', { name: 'Más vendidos' })).getAllByRole('row').slice(1)
const cells = () => rows().map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent!.replace(/\u00a0/g, ' ')))
const names = () => rows().map((row) => row.querySelector('p')!.textContent)
const order = (name: string) => fireEvent.click(screen.getByRole('radio', { name }))

describe('Más vendidos', () => {
  it('goes by quantity, and by amount when it is asked for', () => {
    render(table([API, PIQUE]))
    expect(screen.getByRole('radio', { name: 'Por cantidad' })).toBeChecked()
    // The category is there twice: below the name only in a narrow window.
    expect(cells()).toEqual([
      ['1', 'ApiBebidas', 'Bebidas', '20', 'Bs 100,00'],
      ['2', 'Pique machoPlatos', 'Platos', '5', 'Bs 400,00'],
    ])
    order('Por monto')
    expect(names()).toEqual(['Pique macho', 'Api'])
    expect(cells()[0]![0]).toBe('1')
  })

  it('has the larger amount first when the quantity is the same, and the other way round', () => {
    const cheap = soldDish(1, 'Té', { quantity: 5, totalCentavos: 2500 })
    const few = soldDish(2, 'Fricasé', { quantity: 1, totalCentavos: 40_000 })
    render(table([cheap, PIQUE, few]))
    expect(names()).toEqual(['Pique macho', 'Té', 'Fricasé'])
    order('Por monto')
    expect(names()).toEqual(['Pique macho', 'Fricasé', 'Té'])
  })

  it('has two rows for two dishes with one name', () => {
    render(table([soldDish(1, 'Jugo'), soldDish(2, 'Jugo', { categoryId: 3 })]))
    expect(cells().map((row) => row[2])).toEqual(['Platos', 'Bebidas'])
  })

  it('has all of them when there are 10 or less', () => {
    render(table(many(10)))
    expect(rows()).toHaveLength(10)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('has the first 10 of 14, and the rest when asked', () => {
    render(table(many(14)))
    expect(rows()).toHaveLength(10)
    fireEvent.click(screen.getByRole('button', { name: 'Ver todos (14)' }))
    expect(rows()).toHaveLength(14)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('keeps the order that was chosen when the dishes change', () => {
    const { rerender } = render(table([API, PIQUE]))
    order('Por monto')
    rerender(table([{ ...API, quantity: 21, totalCentavos: 10_500 }, PIQUE]))
    expect(names()).toEqual(['Pique macho', 'Api'])
    expect(cells()[1]).toContain('21')
  })
})
