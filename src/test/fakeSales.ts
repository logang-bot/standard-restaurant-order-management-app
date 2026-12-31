import type { Sales, SoldCategory, SoldDish } from '@/lib/sales'

/** A Wednesday. What says a date on screen has to run on it: see `onSalesDay`. */
export const SALES_TODAY = '2026-12-30'

export const amount = (orders: number, totalCentavos: number) => ({ orders, totalCentavos })

export const soldCategory = (id: number, name: string, changes: Partial<SoldCategory> = {}): SoldCategory => ({
  id,
  name,
  color: 'orange',
  quantity: 1,
  totalCentavos: 1000,
  ...changes,
})

export const soldDish = (id: number, name: string, changes: Partial<SoldDish> = {}): SoldDish => ({
  id,
  name,
  categoryId: 1,
  quantity: 1,
  totalCentavos: 1000,
  ...changes,
})

/** Three orders of today for Bs 100,00: 2 *Silpancho* and 6 *Api*, and one that
 *  was cancelled. */
export const sampleSales = (changes: Partial<Sales> = {}): Sales => ({
  today: SALES_TODAY,
  from: SALES_TODAY,
  to: SALES_TODAY,
  ...amount(3, 10_000),
  averageCentavos: 3333,
  services: { dineIn: amount(2, 6000), takeaway: amount(1, 4000) },
  timeline: null,
  hours: [
    { hour: 12, ...amount(2, 7000) },
    { hour: 13, ...amount(1, 3000) },
  ],
  categories: [
    soldCategory(1, 'Platos', { quantity: 2, totalCentavos: 7000 }),
    soldCategory(3, 'Bebidas', { color: 'blue', quantity: 6, totalCentavos: 3000 }),
  ],
  dishes: [
    soldDish(31, 'Api', { categoryId: 3, quantity: 6, totalCentavos: 3000 }),
    soldDish(11, 'Silpancho', { quantity: 2, totalCentavos: 7000 }),
  ],
  cancelled: { orders: 1, reasons: [{ reason: 'El cliente se fue', orders: 1 }], others: 0 },
  ...changes,
})

/** The same days, in which nothing was registered. */
export const noSales = (changes: Partial<Sales> = {}): Sales =>
  sampleSales({
    ...amount(0, 0),
    averageCentavos: null,
    services: { dineIn: amount(0, 0), takeaway: amount(0, 0) },
    hours: [],
    categories: [],
    dishes: [],
    cancelled: { orders: 0, reasons: [], others: 0 },
    ...changes,
  })
