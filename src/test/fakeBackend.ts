import { vi } from 'vitest'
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

interface Call {
  method: string
  path: string
  body: unknown
}

/** Answers `fetch` by method and path, and records every call. */
export class FakeBackend {
  status = backupStatus()
  menu = sampleMenu()
  readonly calls: Call[] = []
  private readonly answers = new Map<string, () => Response | Promise<Response>>()

  constructor() {
    this.answer('GET', '/api/health', () =>
      json(200, { status: 'ok', appVersion: '0.1.0', schemaVersion: 3 }),
    )
    this.answer('GET', '/api/backups', () => json(200, this.status))
    this.answer('GET', '/api/menu', () => json(200, this.menu))
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET'
      const path = new URL(url).pathname
      const body = init.body ? (JSON.parse(String(init.body)) as unknown) : undefined
      this.calls.push({ method, path, body })
      const answer = this.answers.get(`${method} ${path}`)
      if (!answer) return json(404, { error: { code: 'not_found', message: '' } })
      return answer()
    })
  }

  answer(method: string, path: string, answer: () => Response | Promise<Response>): void {
    this.answers.set(`${method} ${path}`, answer)
  }

  refuse(method: string, path: string, status: number, code: string): void {
    this.answer(method, path, () => json(status, { error: { code, message: 'english detail' } }))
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

  /** Calls that change something. */
  get writes(): Call[] {
    return this.calls.filter((call) => call.method !== 'GET')
  }
}

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}
