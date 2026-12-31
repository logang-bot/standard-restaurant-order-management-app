import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useAccess, type Employee } from '@/lib/access'
import type { Approval } from '@/lib/approval'
import { es } from '@/strings/es'
import { PinPad, PinRefused } from './PinPad'
import { RecoverForm } from './RecoverForm'

/** Opens Administrar with a manager's PIN, or with the recovery code. */
export function ManagerPad({
  onOpened,
  onCancel,
}: {
  /** Called as Administrar opens. */
  onOpened: () => void
  onCancel: () => void
}) {
  const { manage, openManage } = useAccess()
  const [forgot, setForgot] = useState(false)
  const locked = manage === 'locked'
  const text = es.access

  if (forgot) return <RecoverForm onRecovered={onOpened} onCancel={() => setForgot(false)} />
  return (
    <PinPad
      title={text.managerPin}
      text={locked ? text.lockedHint : text.managerPinHint}
      success={text.openingManage}
      locked={locked}
      onPin={async (pin) => {
        const enter = await openManage(pin)
        return () => {
          enter()
          onOpened()
        }
      }}
      onCancel={onCancel}
    >
      <ForgotPin onClick={() => setForgot(true)} />
    </PinPad>
  )
}

/** Asks for a manager's PIN for one action, over whatever asked for it. */
export function ApprovalPad({ approval }: { approval: Approval }) {
  const { recoveryCode } = useAccess()
  const [forgot, setForgot] = useState(false)
  const [recovered, setRecovered] = useState(false)
  const text = es.access

  if (forgot) {
    return (
      <RecoverForm
        submitLabel={text.recoverForAction}
        onRecovered={() => {
          setRecovered(true)
          setForgot(false)
        }}
        onCancel={() => setForgot(false)}
      />
    )
  }
  // The new code is on screen, once. Then the PIN is asked for again.
  if (recoveryCode) return null
  return (
    <PinPad
      title={text.managerPin}
      text={recovered ? text.recoveredForAction : text.actionPinHint}
      onPin={approval.enter}
      onCancel={approval.cancel}
    >
      <ForgotPin onClick={() => setForgot(true)} />
    </PinPad>
  )
}

function ForgotPin({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="link" onClick={onClick}>
      {es.access.forgotPin}
    </Button>
  )
}

/** Signs an employee in while PIN login is on. Without a PIN yet, they create
 *  it here, typing it twice. */
export function EmployeePad({
  employee,
  onSignedIn,
  onCancel,
}: {
  employee: Employee
  onSignedIn: () => void
  onCancel: () => void
}) {
  const { signIn } = useAccess()
  const [first, setFirst] = useState<string>()
  const text = es.access

  async function enter(secret: { pin: string } | { newPin: string }) {
    const signedIn = await signIn(employee.id, secret)
    return () => {
      signedIn()
      onSignedIn()
    }
  }

  async function create(pin: string) {
    setFirst(first === undefined ? pin : undefined)
    if (first === undefined) return
    if (pin !== first) throw new PinRefused(text.pinsDiffer)
    return enter({ newPin: pin })
  }

  if (employee.hasPin) {
    return (
      <PinPad
        title={text.pinOf(employee.name)}
        text={text.pinOfHint}
        onPin={(pin) => enter({ pin })}
        onCancel={onCancel}
      />
    )
  }
  return (
    <PinPad
      title={first === undefined ? text.createPin : text.repeatPin}
      text={first === undefined ? text.createPinHint(employee.name) : text.repeatPinHint}
      onPin={create}
      onCancel={onCancel}
    />
  )
}
