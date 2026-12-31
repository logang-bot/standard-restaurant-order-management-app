import { vi } from 'vitest'
import type { AccessData, Employee } from '@/lib/access'
import type { BackupInfo, BackupStatus } from '@/lib/backups'
import type { Category, Menu, MenuItem } from '@/lib/menu'
import type { Order, OrderLine, OrderList, OrderStatus, Service } from '@/lib/orders'
import type { Hours, ReservationStatus } from '@/lib/reservations'
import type { TicketOptions } from '@/lib/restaurant'
import { searchKey } from '@/lib/text'
import { FakeReservations, type SentReservation } from './fakeReservations'
import { FakeSales } from './fakeSalesBackend'
import { fakeTicket, fakeTicketDay } from './fakeTickets'

/** Dates without a year in the UI, whenever the tests run. */
const THIS_YEAR = new Date().getFullYear()

export const DEC_18: BackupInfo = {
  name: 'pedidos-2026-12-18_143000.db',
  takenAt: new Date(THIS_YEAR, 11, 18, 14, 30).toISOString(),
  sizeBytes: 40_960,
  kind: 'regular',
  restoringTakenAt: null,
  sourceEmpty: false,
}

export const BEFORE_RESTORE: BackupInfo = {
  name: 'pedidos-2026-12-25_183000.db',
  takenAt: new Date(THIS_YEAR, 11, 25, 18, 30).toISOString(),
  sizeBytes: 1_258_291,
  kind: 'before_restore',
  restoringTakenAt: DEC_18.takenAt,
  sourceEmpty: false,
}

export function backupStatus(changes: Partial<BackupStatus> = {}): BackupStatus {
  return {
    folder: '/media/usb/Copias',
    keepDays: 30,
    lastSuccessAt: new Date().toISOString(),
    lastError: null,
    warning: 'none',
    folderReachable: true,
    restoreNotice: null,
    backups: [BEFORE_RESTORE, DEC_18],
    ...changes,
  }
}

export function category(id: number, name: string, changes: Partial<Category> = {}): Category {
  return { id, name, color: 'blue', active: true, ...changes }
}

export function menuItem(
  id: number,
  categoryId: number,
  name: string,
  changes: Partial<MenuItem> = {},
): MenuItem {
  return {
    id,
    categoryId,
    name,
    priceCentavos: 1500,
    description: '',
    shortName: '',
    popular: false,
    soldOut: false,
    active: true,
    ...changes,
  }
}

/** *Platos* (1: Silpancho, Pique macho hidden, Majadito), *Sopas* (2: Chairo)
 *  and *Desayunos* (3), hidden and without items. */
export function sampleMenu(): Menu {
  return {
    businessDay: '2026-12-20',
    categories: [
      category(1, 'Platos', { color: 'orange' }),
      category(2, 'Sopas', { color: 'red' }),
      category(3, 'Desayunos', { color: 'mustard', active: false }),
    ],
    items: [
      menuItem(11, 1, 'Silpancho', { priceCentavos: 3500, popular: true }),
      menuItem(12, 1, 'Pique macho', { priceCentavos: 6000, active: false }),
      menuItem(13, 1, 'Majadito', { priceCentavos: 3000, description: 'Arroz con charque.' }),
      menuItem(21, 2, 'Chairo', { priceCentavos: 1800, soldOut: true }),
    ],
  }
}

/** What the order view needs: *Platos* (1), *Sopas* (2) and *Bebidas* (3), with
 *  a hidden dish, and two categories without visible ones. */
export function counterMenu(): Menu {
  return {
    businessDay: '2026-12-20',
    categories: [
      category(1, 'Platos', { color: 'orange' }),
      category(2, 'Sopas', { color: 'red' }),
      category(3, 'Bebidas', { color: 'blue' }),
      category(4, 'Desayunos', { active: false }),
      category(5, 'Postres', { color: 'pink' }),
    ],
    items: [
      menuItem(11, 1, 'Silpancho', { priceCentavos: 3500, popular: true }),
      menuItem(12, 1, 'Pique macho', { priceCentavos: 6000 }),
      menuItem(13, 1, 'Majadito', { priceCentavos: 3000, popular: true, active: false }),
      menuItem(14, 1, 'Salteña de carne', { priceCentavos: 700 }),
      menuItem(21, 2, 'Chairo', { priceCentavos: 1800 }),
      menuItem(31, 3, 'Api', { priceCentavos: 650, popular: true }),
      menuItem(32, 3, 'Limonada', { priceCentavos: 800 }),
      menuItem(51, 5, 'Flan', { priceCentavos: 900, active: false }),
    ],
  }
}

const isFinished = (status?: OrderStatus) => status === 'delivered' || status === 'cancelled'

/** Order *#n*, registered by *Ana* a moment ago: 1 *Silpancho* for *Cliente n*.
 *  A finished one was finished just now. */
export function sampleOrder(n: number, changes: Partial<Order> = {}): Order {
  return {
    id: n,
    businessDay: '2026-12-20',
    number: n,
    customerName: `Cliente ${n}`,
    service: 'dine_in',
    status: 'new',
    undone: false,
    cancelReason: null,
    finishedAt: isFinished(changes.status) ? new Date().toISOString() : null,
    version: 1,
    totalCentavos: 3500,
    createdAt: new Date().toISOString(),
    createdBy: { id: 2, name: 'Ana' },
    lines: [{ itemId: 11, name: 'Silpancho', unitPriceCentavos: 3500, quantity: 1, note: '' }],
    ...changes,
  }
}

/** The newest first, as the backend gives them. */
export const orderList = (orders: Order[], changes: Partial<OrderList> = {}): OrderList => ({
  businessDay: '2026-12-20',
  duplicateMinutes: 15,
  queueOrder: 'ready_first',
  orders,
  ...changes,
})

export function employee(id: number, name: string, changes: Partial<Employee> = {}): Employee {
  return { id, name, role: 'receptionist', active: true, hasPin: false, ...changes }
}

/** The PIN of every employee who has one, except *Marcelo*, the manager. */
export const PIN = '3333'
export const MANAGER_PIN = '1111'

/** Receptionists *Ana* (2, with a PIN) and *Luis* (3, without), and the
 *  manager *Marcelo* (1). */
export function sampleAccess(changes: Partial<AccessData> = {}): AccessData {
  return {
    employees: [
      employee(2, 'Ana', { hasPin: true }),
      employee(3, 'Luis'),
      employee(1, 'Marcelo', { role: 'manager', hasPin: true }),
    ],
    hasManager: true,
    requirePin: false,
    idleLockMinutes: null,
    pinFree: false,
    hideAfterMinutes: 5,
    ...changes,
  }
}

/** Only the manager *Marcelo* (1), which is how most tests start. */
export const onlyMarcelo = (): AccessData =>
  sampleAccess({ employees: [employee(1, 'Marcelo', { role: 'manager', hasPin: true })] })

/** As in a new installation. */
export const NOBODY: AccessData = {
  employees: [],
  hasManager: false,
  requirePin: false,
  idleLockMinutes: null,
  pinFree: false,
  hideAfterMinutes: 5,
}

interface Call {
  method: string
  path: string
  body: unknown
  /** What is searched, the day that is asked for, or all that is asked of the
   *  sales. */
  text?: string
}

type Headers = Record<string, string>
type Answer = (body: unknown, headers: Headers, text: string) => Response | Promise<Response>

interface SignIn {
  employeeId: number
  pin?: string
  newPin?: string
}

interface NewLine {
  itemId: number
  quantity: number
  note: string
}

interface OrderContent {
  customerName: string
  service: Service
  lines: NewLine[]
  totalCentavos: number
}
type NewOrder = OrderContent & { idempotencyKey: string; confirmedDuplicateId?: number }
type OrderEdit = OrderContent & { version: number }

/** The status before each one. */
const BEFORE: Partial<Record<OrderStatus, OrderStatus>> = { preparing: 'new', ready: 'preparing', delivered: 'ready' }

/** Answers `fetch` by method and path, and records every call. */
export class FakeBackend {
  status = backupStatus()
  menu = sampleMenu()
  orders = orderList([])
  /** Of other days: only a search finds them. */
  older: Order[] = []
  access = onlyMarcelo()
  /** *Marcelo*'s. */
  managerPin = MANAGER_PIN
  /** Whose session each token is. */
  private readonly sessions = new Map<string, Employee>()
  /** The order that each key saved. */
  private readonly keys = new Map<string, number>()
  restaurant = { name: 'Pensión Doña Rosa' as string | null, hasData: true }
  readonly reservations = new FakeReservations()
  readonly sales = new FakeSales()
  ticketOptions: TicketOptions = { header: '', footer: '', paperMm: 80 }
  readonly calls: Call[] = []
  /** The headers of each call, in the same order. */
  readonly headers: Headers[] = []
  private tokens = 0
  private readonly answers = new Map<string, Answer>()
  /** The answers it starts with. */
  private readonly first: ReadonlyMap<string, Answer>

  constructor() {
    this.answer('GET', '/api/health', () =>
      json(200, { status: 'ok', appVersion: '0.1.0', schemaVersion: 3 }),
    )
    this.answer('GET', '/api/backups', () => json(200, this.status))
    this.answer('GET', '/api/menu', () => json(200, this.menu))
    this.answer('GET', '/api/orders', () => json(200, this.orders))
    const restaurant = () => json(200, { ...this.restaurant, ticket: this.ticketOptions })
    this.answer('GET', '/api/restaurant', restaurant)
    this.answer('PUT', '/api/restaurant', (body) => {
      const { ticket = this.ticketOptions, ...changes } = body as { name?: string; ticket?: TicketOptions }
      this.ticketOptions = ticket
      this.restaurant = { ...this.restaurant, ...changes }
      return restaurant()
    })
    this.answer('GET', '/api/tickets', (_body, _headers, day) =>
      json(200, fakeTicketDay(this.everyOrder, this.orders.businessDay, day)),
    )
    this.answerReservations()
    this.answer('GET', '/api/access', () => json(200, this.access))
    this.answer('POST', '/api/session', (body) => this.signIn(body as SignIn))
    this.answer('DELETE', '/api/session', () => new Response(null, { status: 204 }))
    this.answer('POST', '/api/manage', (body) => {
      const { pin } = body as { pin?: string }
      const free = !this.access.hasManager || (this.access.pinFree && pin === undefined)
      const refused = !free && this.refusePin(pin)
      if (refused) return refused
      const token = `manage-${++this.tokens}`
      this.sales.openedBy(token, pin)
      return json(200, { token })
    })
    this.answer('PUT', '/api/access/pin-free', (body, headers) => {
      const { on, hideAfterMinutes } = body as { on: boolean; hideAfterMinutes: number }
      const changes = on !== this.access.pinFree
      if (changes) this.sales.openedBy(undefined)
      const refused = changes && this.refusePin(headers['X-Manager-Pin'])
      if (refused) return refused
      const requirePin = this.access.requirePin && !on
      this.access = { ...this.access, pinFree: on, hideAfterMinutes, requirePin }
      const token = changes && !on ? { token: `manage-${++this.tokens}` } : {}
      return json(200, { access: this.access, ...token })
    })
    this.answer('DELETE', '/api/manage', () => {
      this.sales.openedBy(undefined)
      return new Response(null, { status: 204 })
    })
    this.answer('GET', '/api/sales', (_body, headers, query) => this.sales.read(query, { headers, access: this.access }))
    this.answer('GET', '/api/sales/cancelled', (_body, headers, query) => this.sales.readCancelled(query, { headers, access: this.access }))
    this.answer('POST', '/api/sales/export', (body, headers) =>
      this.sales.export((body as { path: string }).path, { headers, access: this.access }),
    )
    this.answer('POST', '/api/sales/export/download', (_body, headers) => this.sales.download({ headers, access: this.access }))
    this.answer('POST', '/api/orders', (body, headers) => this.register(body as NewOrder, headers))
    this.answer('PUT', '/api/orders/settings', (body) => {
      this.orders = { ...this.orders, ...(body as Partial<OrderList>) }
      return new Response(null, { status: 204 })
    })
    this.answer('GET', '/api/orders/search', (_body, _headers, text) => json(200, this.search(text)))
    this.first = new Map(this.answers)
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET'
      const { pathname: path, searchParams } = new URL(url)
      const body = init.body ? (JSON.parse(String(init.body)) as unknown) : undefined
      const query = path.startsWith('/api/sales') ? searchParams.toString() : undefined
      const text = query ?? searchParams.get('text') ?? searchParams.get('day') ?? undefined
      this.calls.push({ method, path, body, text })
      const headers = (init.headers ?? {}) as Headers
      this.headers.push(headers)
      const answer = this.answers.get(`${method} ${path}`) ?? this.answerById(method, path)
      if (!answer) return refusal(404, 'not_found')
      return answer(body, headers, text ?? '')
    })
  }

  /** Does what it does at the start, but its answer never arrives. */
  loseAnswer(method: string, path: string): void {
    this.accept(method, path)
    const answer = this.answers.get(`${method} ${path}`) ?? this.answerById(method, path)!
    this.answer(method, path, async (...request) => {
      await answer(...request)
      throw new TypeError('fetch failed')
    })
  }

  /** As *Ana*, now. */
  private saveHours(day: string, hours: Hours | null): Response {
    const by = { changedBy: { id: 2, name: 'Ana' }, changedAt: new Date().toISOString() }
    if (hours) this.reservations.own[day] = { hours, by }
    else delete this.reservations.own[day]
    return new Response(null, { status: 204 })
  }

  /** What `reservations` has. Sends no event: a test announces it. */
  private answerReservations() {
    const { reservations } = this
    this.answer('GET', '/api/tables', () => json(200, { tables: reservations.tables }))
    this.answer('GET', '/api/reservations', (_body, _headers, day) => json(200, reservations.day(day)))
    this.answer('GET', '/api/reservations/search', (_body, _headers, text) => json(200, reservations.search(text)))
    this.answer('GET', '/api/reservations/settings', () => json(200, { dayStart: '04:00', hours: reservations.usual }))
    this.answer('PUT', '/api/reservations/settings', (body) => {
      reservations.usual = (body as { hours: Hours }).hours
      return new Response(null, { status: 204 })
    })
    this.answer('POST', '/api/reservations', (body) => json(201, reservations.save(body as SentReservation)))
  }

  /** The refusal of what isn't the manager's PIN. */
  private refusePin(pin: string | undefined): Response | undefined {
    if (pin === undefined) return refusal(403, 'pin_required')
    if (pin !== this.managerPin) return refusal(403, 'pin_wrong')
  }

  private signIn({ employeeId, pin, newPin }: SignIn): Response {
    const found = this.access.employees.find((e) => e.id === employeeId)
    if (!found?.active) return refusal(404, 'employee_not_found')
    if (this.access.requirePin && !newPin) {
      if (pin === undefined) return refusal(403, 'pin_required')
      if (pin !== (found.role === 'manager' ? this.managerPin : PIN)) return refusal(403, 'pin_wrong')
    }
    const token = `session-${++this.tokens}`
    this.sessions.clear()
    this.sessions.set(token, found)
    return json(200, { token, employeeId })
  }

  /** The routes with the ID of an order or an item. */
  private answerById(method: string, path: string): Answer | undefined {
    const day = /^\/api\/reservations\/days\/([\d-]+)\/hours$/.exec(path)?.[1]
    if (method === 'PUT' && day) return (body) => this.saveHours(day, (body as { hours: Hours | null }).hours)
    const id = Number(/\/(\d+)(?:\/|$)/.exec(path)?.[1])
    switch (`${method} ${path.replace(/\d+/, 'id')}`) {
      case 'GET /api/orders/id':
        return () => {
          const order = this.everyOrder.find((order) => order.id === id)
          return order ? json(200, order) : refusal(404, 'order_not_found')
        }
      case 'GET /api/orders/id/ticket':
        return () => {
          const order = this.everyOrder.find((order) => order.id === id)
          return order ? json(200, fakeTicket(order, this.restaurant.name, this.ticketOptions)) : refusal(404, 'order_not_found')
        }
      case 'POST /api/orders/id/ticket/pdf':
        return (body) => json(201, { file: (body as { path: string }).path.split(/[/\\]/).at(-1) })
      case 'PUT /api/orders/id':
        return (body) => this.edit(id, body as OrderEdit)
      case 'POST /api/orders/id/undo':
        return () => this.finish(id, { status: 'cancelled', undone: true })
      case 'POST /api/orders/id/status':
        return (body) => {
          const { to } = body as { to: OrderStatus }
          return isFinished(to) ? this.finish(id, { status: to }) : this.changeOrder(id, { status: to })
        }
      case 'POST /api/orders/id/status/undo':
        return (body) => {
          const { from } = body as { from: OrderStatus }
          return this.changeOrder(id, { status: BEFORE[from], finishedAt: null })
        }
      case 'POST /api/orders/id/cancel':
        return (body) => {
          const { reason } = body as { reason: string }
          return this.finish(id, { status: 'cancelled', cancelReason: reason.trim() })
        }
      case 'PUT /api/reservations/id':
        return (body) => json(200, this.reservations.save(body as SentReservation, id))
      case 'POST /api/reservations/id/status':
        return (body) => json(200, this.reservations.move(id, (body as { to: ReservationStatus }).to))
      case 'POST /api/reservations/id/status/undo':
        return () => json(200, this.reservations.move(id, 'booked'))
      case 'PUT /api/menu/items/id/sold-out':
        return (body) => {
          const { soldOut } = body as { soldOut: boolean }
          this.changeItem(id, { soldOut })
          return json(200, { id, menu: this.menu })
        }
    }
  }

  /** As another window would leave it. */
  changeItem(id: number, changes: Partial<MenuItem>): void {
    const items = this.menu.items.map((item) => (item.id === id ? { ...item, ...changes } : item))
    this.menu = { ...this.menu, items }
  }

  /** Changes an order without any of the rules, and answers with it. */
  changeOrder(id: number, changes: Partial<Order>): Response {
    const change = (orders: Order[]) =>
      orders.map((order) => (order.id === id ? { ...order, ...changes } : order))
    this.orders = { ...this.orders, orders: change(this.orders.orders) }
    this.older = change(this.older)
    return json(200, this.everyOrder.find((order) => order.id === id))
  }

  /** The same, for the last thing that happens to it. */
  finish(id: number, changes: Partial<Order>): Response {
    return this.changeOrder(id, { finishedAt: new Date().toISOString(), ...changes })
  }

  private get everyOrder(): Order[] {
    return [...this.orders.orders, ...this.older]
  }

  /** By number or part of the name, those of today first. */
  private search(text: string): { orders: Order[]; more: boolean } {
    const key = searchKey(text)
    const number = /^#?(\d+)$/.exec(key)?.[1]
    const byNumber = (order: Order) => order.number === Number(number)
    const byName = (order: Order) => !/^#\d+$/.test(key) && searchKey(order.customerName).includes(key)
    const orders = this.everyOrder.filter((order) => byNumber(order) || byName(order))
    return { orders, more: false }
  }

  private lines(lines: NewLine[], had: OrderLine[] = []): OrderLine[] {
    return lines.map((line) => {
      const item = this.menu.items.find((item) => item.id === line.itemId)!
      const kept = had.find((other) => other.itemId === line.itemId)
      const { name, unitPriceCentavos } = kept ?? { name: item.name, unitPriceCentavos: item.priceCentavos }
      return { ...line, name, unitPriceCentavos }
    })
  }

  /** Saves the order as whoever is signed in. Only checks the session and the
   *  key: the other refusals are given with `refuse`. */
  private register({ idempotencyKey, customerName, service, lines, totalCentavos }: NewOrder, headers: Headers) {
    const user = this.sessions.get(headers['X-Session'] ?? '')
    if (!user) return refusal(403, 'session_required')
    const saved = this.orders.orders.find((order) => order.id === this.keys.get(idempotencyKey))
    if (saved) return json(200, saved)
    const n = Math.max(0, ...this.orders.orders.map((order) => order.id)) + 1
    const order = sampleOrder(n, {
      customerName,
      service,
      totalCentavos,
      createdBy: { id: user.id, name: user.name },
      lines: this.lines(lines),
    })
    this.keys.set(idempotencyKey, n)
    this.orders = { ...this.orders, orders: [order, ...this.orders.orders] }
    return json(201, order)
  }

  private edit(id: number, { version, customerName, service, lines, totalCentavos }: OrderEdit): Response {
    const order = this.everyOrder.find((order) => order.id === id)!
    const changes = { customerName, service, totalCentavos, lines: this.lines(lines, order.lines) }
    return this.changeOrder(id, { ...changes, version: version + 1 })
  }

  answer(method: string, path: string, answer: Answer): void {
    this.answers.set(`${method} ${path}`, answer)
  }

  /** Like `answer`, for an action that needs a manager's PIN in the PIN-free
   *  mode. */
  protect(method: string, path: string, answer: Answer): void {
    this.answer(method, path, (body, headers, text) => {
      const refused = this.access.pinFree && this.refusePin(headers['X-Manager-Pin'])
      return refused || answer(body, headers, text)
    })
  }

  refuse(method: string, path: string, status: number, code: string, data?: unknown): void {
    this.answer(method, path, () => refusal(status, code, data))
  }

  /** Goes back to the answers of the start. */
  accept(method: string, path: string): void {
    const answer = this.first.get(`${method} ${path}`)
    if (answer) this.answers.set(`${method} ${path}`, answer)
    else this.answers.delete(`${method} ${path}`)
  }

  /** Accepts a menu change that turns the menu into `next`. */
  acceptMenu(method: string, path: string, id: number, next: (menu: Menu) => Menu): void {
    this.answer(method, path, () => {
      this.menu = next(this.menu)
      return json(method === 'POST' ? 201 : 200, { id, menu: this.menu })
    })
  }

  /** Makes a request fail as if the backend were gone. */
  unreachable(method: string, path: string): void {
    this.answer(method, path, () => Promise.reject(new TypeError('fetch failed')))
  }

  /** Calls that change something, without signing in or opening Administrar. */
  get writes(): Call[] {
    return this.calls.filter(
      ({ method, path }) => method !== 'GET' && path !== '/api/session' && path !== '/api/manage',
    )
  }
}

export const refusal = (status: number, code: string, data?: unknown) =>
  json(status, { error: { code, message: 'english detail', data } })

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}
