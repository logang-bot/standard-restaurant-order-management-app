import { useEffect, useEffectEvent, useState } from 'react'
import { flushSync } from 'react-dom'
import { MANAGE_IDLE_MS, useAccess } from './access'
import { Cancelled } from './api'
import { watchIdle } from './idle'

export interface SalesLock {
  /** The sales can be read now. */
  open: boolean
  /** A manager entered their PIN for them, in the PIN-free mode. */
  withPin: boolean
  /** Asks for that PIN. Ends when it was right or the pad was left, and rejects
   *  when something else was wrong. */
  askPin: () => Promise<void>
  /** The backend didn't let them be read. If this window doesn't know yet that the
   *  PIN-free mode is on, it finds out. */
  refused: () => void
}

/** In the usual mode the sales are open with Administrar. In the PIN-free mode
 *  they need a manager's PIN, which lasts while `inView` and in use. */
export function useSalesLock(inView: boolean): SalesLock {
  const { data, manage, retry: reloadAccess } = useAccess()
  const pinFree = data?.pinFree === true
  const { withPin, askPin, forgetPin } = useSalesPin(inView && pinFree)
  const refused = () => {
    forgetPin()
    if (!pinFree) reloadAccess()
  }
  return { open: manage === 'open' && (withPin || !pinFree), withPin, askPin, refused }
}

/** The PIN of a manager for the sales, while it is `wanted`. When the pad is left
 *  the access ends too: *Olvidé mi PIN* may have opened it. */
function useSalesPin(wanted: boolean) {
  const { askPin, openManage, endManageAccess } = useAccess()
  const [withPin, setWithPin] = useState(false)
  if (withPin && !wanted) setWithPin(false)
  const forgetPin = () => setWithPin(false)
  useEndOfPin(withPin, { lock: forgetPin, end: endManageAccess })
  const open = (enter: () => void) => {
    enter()
    setWithPin(true)
  }
  return { withPin, forgetPin, askPin: () => askPin(openManage).then(open, (err) => endAfterPad(err, endManageAccess)) }
}

/** Leaving the pad is no error. */
function endAfterPad(err: unknown, end: () => void) {
  end()
  if (!(err instanceof Cancelled)) throw err
}

/** Locks after a while without use. However it ends, also by leaving, the access
 *  in the backend ends too. */
function useEndOfPin(withPin: boolean, { lock, end }: { lock: () => void; end: () => void }) {
  const lockNow = useEffectEvent(() => flushSync(lock))
  const endNow = useEffectEvent(end)
  useEffect(() => {
    if (!withPin) return
    const stop = watchIdle(MANAGE_IDLE_MS, () => lockNow())
    return () => {
      stop()
      endNow()
    }
  }, [withPin])
}
