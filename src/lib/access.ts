import {
  createContext, useCallback, useContext, useEffect, useEffectEvent, useRef, useState,
} from 'react'
import { flushSync } from 'react-dom'
import { ApiError, Cancelled, type Api } from './api'
import { RESTORING, type EventClient } from './events'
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
  /** Anyone can manage without a PIN. False while there is no manager. */
  pinFree: boolean
  /** Minutes without use before the screen hides, while `pinFree`. */
  hideAfterMinutes: number
}

/** `locked`: still in the page, but it needs a manager's PIN again. */
export type ManageState = 'closed' | 'open' | 'locked'

/** How long Administrar stays open without use. */
export const MANAGE_IDLE_MS = 5 * 60_000

const ACCESS_CHANGED = 'access.changed'

/** An action that waits for a manager's PIN. */
export interface Approval {
  /** Sends the action with the PIN. Rejects when the PIN isn't right. When the
   *  result is called, the pad goes away and the action continues. Without a
   *  result, something else was wrong and it has already gone. */
  enter: (pin: string) => Promise<(() => void) | void>
  cancel: () => void
}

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
  /** Nobody used the app for a while in the PIN-free mode. Nothing else changed. */
  hidden: boolean
  showScreen: () => void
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
  /** Runs an action that needs a manager's PIN in the PIN-free mode. Only the
   *  backend knows whether it does: then the pad asks for it, and `run` is
   *  called again with it. Rejects with `Cancelled` if the pad is left. */
  approve: <T>(run: (pin?: string) => Promise<T>) => Promise<T>
  /** The action the pad is asking for. */
  approval: Approval | undefined
  /** Saves an employee. Gives the ID. */
  saveEmployee: (method: 'POST' | 'PATCH', path: string, body: unknown) => Promise<number>
  saveSettings: (settings: Pick<AccessData, 'requirePin' | 'idleLockMinutes'>) => Promise<void>
  /** Turns the PIN-free mode on or off, or changes its minutes. */
  savePinFree: (on: boolean, hideAfterMinutes: number) => Promise<void>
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
  const [approval, setApproval] = useState<Approval>()
  const [hidden, setHidden] = useState(false)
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
  // The app restarts with other data: what was being asked is over. In a
  // browser the page outlives that, and the pad must not come back.
  const restoring = useEffectEvent(() => approval?.cancel())
  useEffect(
    () =>
      client.onEvent((event) => {
        if (event.type === ACCESS_CHANGED) load()
        if (event.type === RESTORING) restoring()
      }),
    [client, load],
  )

  const user = data?.employees.find((employee) => employee.id === userId && employee.active)
  // Deactivated: not the current user any more, even if reactivated later.
  if (data && userId !== undefined && !user) setUserId(undefined)

  const pinFree = data?.pinFree === true
  // Turned on in another window: nothing to unlock any more.
  if (pinFree && manage === 'locked' && !appLocked) setManage('open')
  if (!pinFree && hidden) setHidden(false)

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
    approval?.cancel()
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

  async function approve<T>(run: (pin?: string) => Promise<T>): Promise<T> {
    try {
      return await run()
    } catch (err) {
      if (!isCode(err, 'pin_required')) throw err
    }
    return new Promise<T>((resolve, reject) => {
      const close = () => setApproval((current) => (current === asked ? undefined : current))
      const asked: Approval = {
        async enter(pin) {
          try {
            const result = await run(pin)
            return () => {
              close()
              resolve(result)
            }
          } catch (err) {
            if (isCode(err, 'pin_wrong') || isCode(err, 'pin_locked')) throw err
            close()
            reject(err)
          }
        },
        cancel() {
          close()
          reject(new Cancelled())
        },
      }
      setApproval(asked)
    })
  }

  async function saveEmployee(method: 'POST' | 'PATCH', path: string, body: unknown) {
    const saved = await approve(async (pin) => {
      const request = ++sent.current
      const answer = await api.send<{ id: number; access: AccessData; recoveryCode?: string }>(
        method,
        path,
        body,
        pin,
      )
      show(request, answer.access)
      return answer
    })
    if (saved.recoveryCode) setRecoveryCode(saved.recoveryCode)
    return saved.id
  }

  async function saveSettings(settings: Pick<AccessData, 'requirePin' | 'idleLockMinutes'>) {
    const request = ++sent.current
    show(request, await api.send<AccessData>('PUT', '/api/access/settings', settings))
  }

  async function savePinFree(on: boolean, hideAfterMinutes: number) {
    await approve(async (pin) => {
      const request = ++sent.current
      const saved = await api.send<{ access: AccessData; token?: string }>(
        'PUT',
        '/api/access/pin-free',
        { on, hideAfterMinutes },
        pin,
      )
      // Turned off: any access from before has ended, so this can't wait for
      // the pad to close.
      if (saved.token) api.setAccess('manage', saved.token)
      show(request, saved.access)
    })
  }

  async function newRecoveryCode() {
    const created = await approve((pin) =>
      api.send<{ recoveryCode: string }>('POST', '/api/access/recovery-code', undefined, pin),
    )
    // Only now, so the pad doesn't cover it.
    setRecoveryCode(created.recoveryCode)
  }

  // Unknown counts as yes: then a PIN opened Administrar, or the backend says.
  const hasManager = data?.hasManager !== false

  const manageRefused = useEffectEvent(() => {
    if (manage !== 'open') return
    // The backend restarted (only in development). Without a manager there is
    // no PIN to ask for.
    if (!hasManager) openManage().then((enter) => enter(), () => {})
    else {
      api.setAccess('manage', undefined)
      setManage('locked')
      // Turned off in another window, and this one hasn't heard about it yet.
      if (data?.pinFree) {
        setData({ ...data, pinFree: false })
        load()
      }
    }
  })
  const sessionRefused = useEffectEvent(() => {
    api.setAccess('session', undefined)
    setUserId(undefined)
    // Perhaps they were deactivated, and this window hasn't heard about it yet.
    load()
  })
  useEffect(
    () =>
      api.onAccessRefused((code) => {
        if (code === 'manage_locked') manageRefused()
        else sessionRefused()
      }),
    [api],
  )

  // Locked before the event that found it goes on to what is under the pointer.
  const lockManageNow = useEffectEvent(() => flushSync(lockManage))
  const lockAppNow = useEffectEvent(() => flushSync(lockApp))
  const hideNow = useEffectEvent(() => flushSync(() => setHidden(true)))

  const watchManage = manage === 'open' && hasManager && !pinFree
  useEffect(() => {
    if (watchManage) return watchIdle(MANAGE_IDLE_MS, () => lockManageNow())
  }, [watchManage])

  const someoneIsIn = user !== undefined || manage === 'open'
  const appIdleMinutes = data?.requirePin && someoneIsIn ? data.idleLockMinutes : null
  useEffect(() => {
    if (appIdleMinutes) return watchIdle(appIdleMinutes * 60_000, () => lockAppNow())
  }, [appIdleMinutes])

  const hideMinutes = pinFree && !hidden ? data.hideAfterMinutes : null
  useEffect(() => {
    if (hideMinutes) return watchIdle(hideMinutes * 60_000, () => hideNow())
  }, [hideMinutes])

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
    hidden,
    showScreen: () => setHidden(false),
    signIn,
    openManage,
    closeManage,
    recover,
    approve,
    approval,
    saveEmployee,
    saveSettings,
    savePinFree,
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
