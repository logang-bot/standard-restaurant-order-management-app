import { LockIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { errorText } from '@/lib/api'
import { es } from '@/strings/es'

const text = es.sales

/** In place of the sales in the PIN-free mode, until a manager's PIN. Its button
 *  has the focus again after the pad is left. */
export function SalesLocked({ onAskPin }: { onAskPin: () => Promise<void> }) {
  const { showError } = useToast()
  const button = useRef<HTMLButtonElement>(null)
  const [timesLeft, setTimesLeft] = useState(0)
  useEffect(() => {
    if (timesLeft > 0) button.current?.focus()
  }, [timesLeft])
  async function ask() {
    await onAskPin().catch((err) => showError(errorText(err)))
    setTimesLeft((n) => n + 1)
  }
  return (
    <div className="flex flex-col items-center gap-4 rounded-lg border bg-card p-12 text-center shadow-sm">
      <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full bg-accent text-accent-foreground">
        <LockIcon className="size-6" />
      </span>
      <div className="space-y-1">
        <p className="text-xl font-medium">{text.locked}</p>
        <p className="measure text-muted-foreground">{text.lockedHint}</p>
      </div>
      <Button ref={button} onClick={() => void ask()}>
        {text.see}
      </Button>
    </div>
  )
}
