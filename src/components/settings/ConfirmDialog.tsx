import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldError, useForm } from '@/components/ui/form'
import { useFocusReturn } from '@/components/ui/form-dialog'
import { es } from '@/strings/es'

/** Explains an action before doing it. If it fails, stays open and says why. */
export function ConfirmDialog({
  title,
  action,
  onConfirm,
  onClose,
  returnFocus,
  staysOnOutsideClick = false,
  children,
}: {
  title: string
  /** The text of the button that does it. */
  action: string
  onConfirm: () => Promise<void>
  onClose: () => void
  /** What gets the focus when it has closed, if it isn't what opened it. */
  returnFocus?: () => HTMLElement | null
  /** For one that opens by itself after a click: the second click of a double
   *  click lands outside. */
  staysOnOutsideClick?: boolean
  children: ReactNode
}) {
  const { form, errors, saving, save } = useForm<never>()
  const giveFocusBack = useFocusReturn(returnFocus)
  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      {/* A long explanation scrolls in a short window. */}
      <DialogContent
        className="max-h-[calc(100vh-1rem)] gap-6 overflow-y-auto"
        onInteractOutside={(event) => staysOnOutsideClick && event.preventDefault()}
        onCloseAutoFocus={giveFocusBack}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription asChild className="space-y-3">
            <div>{children}</div>
          </DialogDescription>
        </DialogHeader>
        <form
          ref={form}
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            void save(
              async () => {
                await onConfirm()
                onClose()
              },
              () => undefined,
            )
          }}
        >
          {errors.form && <FieldError>{errors.form}</FieldError>}
          <DialogFooter>
            <Button type="submit" disabled={saving} aria-busy={saving}>
              {action}
            </Button>
            <Button autoFocus type="button" variant="outline" disabled={saving} onClick={onClose}>
              {es.common.cancel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
