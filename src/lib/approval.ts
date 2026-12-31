import { useState } from 'react'
import { Cancelled, isCode } from './api'

/** Something that waits for a manager's PIN. */
export interface Approval {
  /** Sends it with the PIN. Rejects when the PIN isn't right. When the result is
   *  called, the pad goes away and the rest continues. Without a result,
   *  something else was wrong and it has already gone. */
  enter: (pin: string) => Promise<(() => void) | void>
  cancel: () => void
}

export interface Approving {
  /** What the pad is asking for. */
  approval: Approval | undefined
  /** Runs an action that needs a manager's PIN in the PIN-free mode. Only the
   *  backend knows whether it does: then the pad asks for it, and `run` is
   *  called again with it. Rejects with `Cancelled` if the pad is left. */
  approve: <T>(run: (pin?: string) => Promise<T>) => Promise<T>
  /** The same for what always needs it: the pad asks first. */
  askPin: <T>(run: (pin: string) => Promise<T>) => Promise<T>
}

/** Asks for a manager's PIN for one thing at a time. */
export function useApproval(): Approving {
  const [approval, setApproval] = useState<Approval>()
  const askPin: Approving['askPin'] = (run) =>
    new Promise((resolve, reject) => {
      const close = () => setApproval((current) => (current === asked ? undefined : current))
      const asked = approvalOf(run, { close, resolve, reject })
      setApproval(asked)
    })
  const approve: Approving['approve'] = (run) =>
    run().catch((err) => (isCode(err, 'pin_required') ? askPin(run) : Promise.reject(err)))
  return { approval, approve, askPin }
}

interface Ending<T> {
  close: () => void
  resolve: (result: T) => void
  reject: (err: unknown) => void
}

function approvalOf<T>(run: (pin: string) => Promise<T>, { close, resolve, reject }: Ending<T>): Approval {
  const end = (settle: () => void) => {
    close()
    settle()
  }
  const fail = (err: unknown) => (isAboutThePin(err) ? Promise.reject(err) : end(() => reject(err)))
  return {
    enter: (pin) => run(pin).then((result) => () => end(() => resolve(result)), fail),
    cancel: () => end(() => reject(new Cancelled())),
  }
}

/** The pad stays, and says it. */
const isAboutThePin = (err: unknown) => isCode(err, 'pin_wrong') || isCode(err, 'pin_locked')
