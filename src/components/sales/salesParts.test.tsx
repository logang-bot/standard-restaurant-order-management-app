import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Cancelled, Sales } from '@/lib/sales'
import { amount, sampleSales, soldCategory } from '@/test/fakeSales'
import { click } from '@/test/renderApp'
import { SalesReport } from './SalesReport'

const NBSP = '\u00a0'
const show = (changes: Partial<Sales>) => render(<SalesReport sales={sampleSales(changes)} onRefused={() => {}} />)
const card = (title: string) => within(screen.getByRole('region', { name: title }))
/** The cells of each row of a card, and how long its bar is. */
const rows = (title: string) =>
  [...screen.getByRole('region', { name: title }).querySelectorAll('tbody tr')].map((row) => [
    ...within(row as HTMLElement).getAllByRole('cell').map((cell) => cell.textContent),
    row.querySelector<HTMLElement>('[data-share]')!.style.width,
  ])
const reasons = (count: number, others = 0): Cancelled => ({
  orders: count * 2 + others,
  reasons: Array.from({ length: count }, (_, i) => ({ reason: `Motivo ${i + 1}`, orders: 2 })),
  others,
})

describe('Por categoría', () => {
  it('has each one in the order that it comes, with its share and its dot', () => {
    show({
      totalCentavos: 10_000,
      categories: [
        soldCategory(1, 'Platos', { quantity: 2, totalCentavos: 7460 }),
        soldCategory(3, 'Bebidas', { color: 'blue', quantity: 1210, totalCentavos: 2500 }),
        soldCategory(5, 'Postres', { color: 'pink', totalCentavos: 40 }),
      ],
    })
    expect(rows('Por categoría')).toEqual([
      ['Platos', `75${NBSP}%`, '2', `Bs${NBSP}74,60`, '74.6%'],
      ['Bebidas', `25${NBSP}%`, '1.210', `Bs${NBSP}25,00`, '25%'],
      ['Postres', `menos de 1${NBSP}%`, '1', `Bs${NBSP}0,40`, '0.4%'],
    ])
    expect(screen.getByRole('region', { name: 'Por categoría' }).querySelector('tr:nth-child(2) [data-color]')).toHaveAttribute('data-color', 'blue')
  })
})

describe('Servicio', () => {
  it('has both, also one without orders', () => {
    show({ services: { dineIn: amount(3, 10_000), takeaway: amount(0, 0) } })
    expect(rows('Servicio')).toEqual([
      ['Para aquí', '3', `Bs${NBSP}100,00`, '100%'],
      ['Para llevar', '0', `Bs${NBSP}0,00`, '0%'],
    ])
  })
})

describe('Anulados', () => {
  it('says how many and why, and an order that was undone has its own reason', () => {
    show({ cancelled: { orders: 4, reasons: [{ reason: 'El cliente se fue', orders: 3 }, { reason: null, orders: 1 }], others: 0 } })
    expect(card('Anulados').getByText('4 pedidos')).toBeInTheDocument()
    expect(rows('Anulados')).toEqual([['El cliente se fue', '3', '75%'], ['Deshecho al registrar', '1', '25%']])
  })

  it('has the other reasons together, last', () => {
    show({ cancelled: reasons(10, 20) })
    expect(rows('Anulados')).toHaveLength(11)
    expect(rows('Anulados').at(-1)).toEqual(['Otros motivos', '20', '50%'])
    expect(card('Anulados').getByText('40 pedidos')).toBeInTheDocument()
  })

  it('says that there were none, without a list to see', () => {
    show({ cancelled: reasons(0) })
    expect(card('Anulados').getByText('Ningún pedido anulado.')).toBeInTheDocument()
    expect(card('Anulados').queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('where the parts go', () => {
  const column = (title: string) => screen.getByRole('region', { name: title }).parentElement
  const titles = () => screen.getAllByRole('region').map((region) => region.getAttribute('aria-label'))

  it('has the services over the cancelled orders, or under the categories when these have many reasons', () => {
    const { unmount } = show({ cancelled: reasons(5) })
    expect(column('Servicio')).toBe(column('Anulados'))
    unmount()
    show({ cancelled: reasons(6) })
    expect(column('Servicio')).toBe(column('Por categoría'))
  })

  it('has no charts nor dishes when nothing was sold, only why', () => {
    show({ ...amount(0, 0), averageCentavos: null })
    expect(titles()).toEqual(['Resumen', 'Anulados'])
  })

  it('has the days only when there are several, and by month when the backend says so', () => {
    const bar = { from: '2026-12-01', to: '2026-12-30', ...amount(3, 10_000) }
    const { unmount } = show({})
    expect(titles().slice(0, 2)).toEqual(['Resumen', 'Por hora'])
    unmount()
    show({ from: '2026-01-01', timeline: { unit: 'month', bars: [bar] } })
    expect(titles().slice(0, 3)).toEqual(['Resumen', 'Por mes', 'Por hora'])
    click('Ver como tabla: Por mes')
    expect(screen.getByRole('columnheader', { name: 'Mes' })).toBeInTheDocument()
  })
})
