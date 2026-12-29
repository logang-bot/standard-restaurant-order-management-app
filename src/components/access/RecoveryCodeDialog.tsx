import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useAccess } from '@/lib/access'
import { es } from '@/strings/es'

/** A new recovery code, shown once. Closes only with *Ya lo anoté*. */
export function RecoveryCodeDialog() {
  const { recoveryCode, dismissRecoveryCode } = useAccess()
  if (!recoveryCode) return null
  const text = es.access
  return (
    <Dialog open>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="px-0">{text.codeTitle}</DialogTitle>
          <DialogDescription>{text.codeText}</DialogDescription>
        </DialogHeader>
        <p className="rounded-md bg-secondary px-4 py-5 text-center font-mono text-2xl font-medium tracking-wider text-secondary-foreground select-text">
          {recoveryCode}
        </p>
        <p className="text-center">{text.codeKeep}</p>
        <DialogFooter>
          <Button size="lg" onClick={dismissRecoveryCode}>
            {text.codeDone}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
