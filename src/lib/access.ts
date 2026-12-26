import {
  createContext, useCallback, useContext, useEffect, useEffectEvent, useRef, useState,
} from 'react'
import { flushSync } from 'react-dom'
import { ApiError, type Api } from './api'
import type { EventClient } from './events'
import { watchIdle } from './idle'

/** Shapes of `/api/access` (see backend/src/employees.rs). */
export type Role = 'receptionist' | 'manager'

export interface Employee {
  id: number
  name: string
  role: Role
  active: boolean
  hasPin: boolean
}

export interface AccessData {
  /** Active ones first, each group by name. */
  employees: Employee[]
  /** Without one, the setup is shown, and saving needs no PIN. */
  hasManager: boolean
  requirePin: boolean
  idleLockMinutes: number | null
}

/** `locked`: still in the page, but it needs a manager's PIN again. */
export type ManageState = 'closed' | 'open' | 'locked'

/** How long Administrar stays open without use. */
export const MANAGE_IDLE_MS = 5 * 60_000

const ACCESS_CHANGED = 'access.changed'

export interface AccessValue {
  /** `undefined` until the first load. */
  data: AccessData | undefined
  /** The first load failed, so nobody can be chosen. */
  failed: boolean
  retry: () => void
  /** The current user, while they are active. */
  user: Employee | undefined
  manage: ManageState
  /** The idle lock of PIN login locked the app, and nobody has got in since. */
  appLocked: boolean
  /** Asks the backend to make an employee the current user. `newPin` creates
   *  their first PIN. The screen changes when the result is called, so the pad
   *  can show that the PIN was right first. */
  signIn: (id: number, secret?: { pin?: string; newPin?: string }) => Promise<() => void>
  /** Asks the backend to open Administrar. Like `signIn`, it opens when the
   *  result is called. */
  openManage: (pin?: string) => Promise<() => void>
  /** Leaves Administrar. */
  closeManage: () => void
  /** Sets a manager's PIN with the recovery code, and opens Administrar. */
  recover: (code: string, employeeId: number, newPin: string) => Promise<void>
  /** Saves an employee. Gives the ID. */
  saveEmployee: (method: 'POST' | 'PATCH', path: string, body: unknown) => Promise<number>
  saveSettings: (settings: Pick<AccessData, 'requirePin' | 'idleLockMinutes'>) => Promise<void>
  newRecoveryCode: () => Promise<void>
  /** A new recovery code, until someone has written it down. */
  recoveryCode: string | undefined
  dismissRecoveryCode: () => void
}

/** Loads who can use the app, and holds who is using it. Used once, by the
 *  provider. */
export function useLiveAccess(api: Api, client: EventClient, reloadCount: number): AccessValue {
  const [data, setData] = useState<AccessData>()
  const [failed, setFailed] = useState(false)
  const [userId, setUserId] = useState<number>()
  /** Who was the current user when the app locked. */
  const [lockedUserId, setLockedUserId] = useState<number>()
  const [manage, setManage] = useState<ManageState>('closed')
  const [appLocked, setAppLocked] = useState(false)
  const [recoveryCode, setRecoveryCode] = useState<string>()
  // As in lib/menu.ts: an answer older than the one shown is dropped.
  const sent = useRef(0)
  const shown = useRef(0)

  const show = useCallback((request: number, next: AccessData) => {
    if (request < shown.current) return
    shown.current = request
    setData(next)
    setFailed(false)
  }, [])

  const load = useCallback(() => {
    const request = ++sent.current
    api
      .get<AccessData>('/api/access')
      .then((next) => show(request, next))
      .catch(() => {
        if (request === sent.current && shown.current === 0) setFailed(true)
      })
  }, [api, show])

  useEffect(load, [load, reloadCount])
  useEffect(
    () =>
      client.onEvent((event) => {
        if (event.type === ACCESS_CHANGED) load()
      }),
    [client, load],
  )

  const user = data?.employees.find((employee) => employee.id === userId && employee.active)
  // Deactivated: not the current user any more, even if reactivated later.
  if (data && userId !== undefined && !user) setUserId(undefined)

  /** Ends an access in the backend. The screen doesn't wait for it, so it
   *  also locks when the backend can't be reached. */
  function end(kind: 'session' | 'manage') {
    api.send('DELETE', `/api/${kind}`).catch(() => {})
    api.setAccess(kind, undefined)
  }

  function closeManage() {
    if (manage === 'closed') return
    end('manage')
    setManage('closed')
  }

  function lockManage() {
    if (manage !== 'open') return
    end('manage')
    setManage('locked')
  }

  function lockApp() {
    lockManage()
    end('session')
    setLockedUserId(userId)
    setUserId(undefined)
    setAppLocked(true)
  }

  async function signIn(id: number, secret: { pin?: string; newPin?: string } = {}) {
    const session = await api.send<{ token: string }>('POST', '/api/session', {
      employeeId: id,
      ...secret,
    })
    return () => {
      api.setAccess('session', session.token)
      // Administrar was someone else's.
      if (id !== (userId ?? lockedUserId)) closeManage()
      setUserId(id)
      setLockedUserId(undefined)
      setAppLocked(false)
    }
  }

  function managing(token: string) {
    api.setAccess('manage', token)
    setManage('open')
    setAppLocked(false)
  }

  async function openManage(pin?: string) {
    const { token } = await api.send<{ token: string }>('POST', '/api/manage', { pin })
    return () => managing(token)
  }

  async function recover(code: string, employeeId: number, newPin: string) {
    const recovered = await api.send<{ token: string; recoveryCode: string }>(
      'POST',
      '/api/manage/recover',
      { code, employeeId, newPin },
    )
    managing(recovered.token)
    setRecoveryCode(recovered.recoveryCode)
  }

  async function saveEmployee(method: 'POST' | 'PATCH', path: string, body: unknown) {
    const request = ++sent.current
    const saved = await api.send<{ id: number; access: AccessData; recoveryCode?: string }>(
      method,
      path,
      body,
    )
    show(request, saved.access)
    if (saved.recoveryCode) setRecoveryCode(saved.recoveryCode)
    return saved.id
  }

  async function saveSettings(settings: Pick<AccessData, 'requirePin' | 'idleLockMinutes'>) {
    const request = ++sent.current
    show(request, await api.send<AccessData>('PUT', '/api/access/settings', settings))
  }

  async function newRecoveryCode() {
    const created = await api.send<{ recoveryCode: string }>('POST', '/api/access/recovery-code')
    setRecoveryCode(created.recoveryCode)
  }

  // Unknown counts as yes: then a PIN opened Administrar, or the backend says.
  const hasManager = data?.hasManager !== false

  const refused = useEffectEvent(() => {
    if (manage !== 'open') return
    // The backend restarted (only in development). Without a manager there is
    // no PIN to ask for.
    if (!hasManager) openManage().then((enter) => enter(), () => {})
    else {
      api.setAccess('manage', undefined)
      setManage('locked')
    }
  })
  useEffect(() => api.onManageLocked(() => refused()), [api])

  // Locked before the event that found it goes on to what is under the pointer.
  const lockManageNow = useEffectEvent(() => flushSync(lockManage))
  const lockAppNow = useEffectEvent(() => flushSync(lockApp))

  const watchManage = manage === 'open' && hasManager
  useEffect(() => {
    if (watchManage) return watchIdle(MANAGE_IDLE_MS, () => lockManageNow())
  }, [watchManage])

  const someoneIsIn = user !== undefined || manage === 'open'
  const appIdleMinutes = data?.requirePin && someoneIsIn ? data.idleLockMinutes : null
  useEffect(() => {
    if (appIdleMinutes) return watchIdle(appIdleMinutes * 60_000, () => lockAppNow())
  }, [appIdleMinutes])

  return {
    data,
    failed,
    retry: () => {
      setFailed(false)
      load()
    },
    user,
    manage,
    appLocked,
    signIn,
    openManage,
    closeManage,
    recover,
    saveEmployee,
    saveSettings,
    newRecoveryCode,
    recoveryCode,
    dismissRecoveryCode: () => setRecoveryCode(undefined),
  }
}

export const AccessContext = createContext<AccessValue | null>(null)

export function useAccess(): AccessValue {
  const value = useContext(AccessContext)
  if (!value) throw new Error('useAccess must be used inside AccessProvider')
  return value
}

/** Whether an error is the API's `code`. */
export const isCode = (err: unknown, code: string) => err instanceof ApiError && err.code === code
