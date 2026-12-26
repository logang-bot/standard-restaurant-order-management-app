import { vi } from 'vitest'
import type { AccessData, Employee } from '@/lib/access'
import type { BackupInfo, BackupStatus } from '@/lib/backups'
import type { Category, Menu, MenuItem } from '@/lib/menu'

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
}

type Headers = Record<string, string>
type Answer = (body: unknown, headers: Headers) => Response | Promise<Response>

interface SignIn {
  employeeId: number
  pin?: string
  newPin?: string
}

/** Answers `fetch` by method and path, and records every call. */
export class FakeBackend {
  status = backupStatus()
  menu = sampleMenu()
  access = onlyMarcelo()
  /** *Marcelo*'s. */
  managerPin = MANAGER_PIN
  restaurant = { name: 'Pensión Doña Rosa' as string | null, hasData: true }
  readonly calls: Call[] = []
  /** The headers of each call, in the same order. */
  readonly headers: Headers[] = []
  private tokens = 0
  private readonly answers = new Map<string, Answer>()

  constructor() {
    this.answer('GET', '/api/health', () =>
      json(200, { status: 'ok', appVersion: '0.1.0', schemaVersion: 3 }),
    )
    this.answer('GET', '/api/backups', () => json(200, this.status))
    this.answer('GET', '/api/menu', () => json(200, this.menu))
    this.answer('GET', '/api/restaurant', () => json(200, this.restaurant))
    this.answer('PUT', '/api/restaurant', (body) => {
      this.restaurant = { ...this.restaurant, ...(body as { name: string }) }
      return json(200, this.restaurant)
    })
    this.answer('GET', '/api/access', () => json(200, this.access))
    this.answer('POST', '/api/session', (body) => this.signIn(body as SignIn))
    this.answer('DELETE', '/api/session', () => new Response(null, { status: 204 }))
    this.answer('POST', '/api/manage', (body) => {
      const { pin } = body as { pin?: string }
      const free = !this.access.hasManager || (this.access.pinFree && pin === undefined)
      return (!free && this.refusePin(pin)) || json(200, { token: `manage-${++this.tokens}` })
    })
    this.answer('PUT', '/api/access/pin-free', (body, headers) => {
      const { on, hideAfterMinutes } = body as { on: boolean; hideAfterMinutes: number }
      const changes = on !== this.access.pinFree
      const refused = changes && this.refusePin(headers['X-Manager-Pin'])
      if (refused) return refused
      const requirePin = this.access.requirePin && !on
      this.access = { ...this.access, pinFree: on, hideAfterMinutes, requirePin }
      const token = changes && !on ? { token: `manage-${++this.tokens}` } : {}
      return json(200, { access: this.access, ...token })
    })
    this.answer('DELETE', '/api/manage', () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET'
      const path = new URL(url).pathname
      const body = init.body ? (JSON.parse(String(init.body)) as unknown) : undefined
      this.calls.push({ method, path, body })
      const headers = (init.headers ?? {}) as Headers
      this.headers.push(headers)
      const answer = this.answers.get(`${method} ${path}`)
      if (!answer) return refusal(404, 'not_found')
      return answer(body, headers)
    })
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
    return json(200, { token: `session-${++this.tokens}`, employeeId })
  }

  answer(method: string, path: string, answer: Answer): void {
    this.answers.set(`${method} ${path}`, answer)
  }

  /** Like `answer`, for an action that needs a manager's PIN in the PIN-free
   *  mode. */
  protect(method: string, path: string, answer: Answer): void {
    this.answer(method, path, (body, headers) => {
      const refused = this.access.pinFree && this.refusePin(headers['X-Manager-Pin'])
      return refused || answer(body, headers)
    })
  }

  refuse(method: string, path: string, status: number, code: string): void {
    this.answer(method, path, () => refusal(status, code))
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

export const refusal = (status: number, code: string) =>
  json(status, { error: { code, message: 'english detail' } })

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}
