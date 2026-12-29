import { useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { FieldError } from '@/components/ui/form'
import { es } from '@/strings/es'

/** Gives the focus back when a dialog closes: to what had it when it opened, or
 *  to `returnFocus` where that one is gone by then, such as an entry of a menu.
 *  It isn't scrolled into view: what was saved can have taken it far away. */
export function useFocusReturn(returnFocus?: () => HTMLElement | null) {
  const [opener] = useState(() => document.activeElement)
  return (event: Event) => {
    event.preventDefault()
    const target = returnFocus ? returnFocus() : opener
    if (target instanceof HTMLElement) target.focus({ preventScroll: true })
  }
}

/** A dialog with a form. The buttons, and an error that belongs to no field,
 *  stay in view while long forms scroll. */
export function FormDialog({
  title,
  submitLabel,
  submitIcon,
  closeLabel = es.common.cancel,
  danger = false,
  form,
  saving,
  error,
  returnFocus,
  onSubmit,
  onClose,
  children,
}: {
  title: string
  /** Without it, the form can only be closed. */
  submitLabel?: string
  submitIcon?: ReactNode
  closeLabel?: string
  /** What it does can't be undone. */
  danger?: boolean
  form: React.RefObject<HTMLFormElement | null>
  saving: boolean
  error?: string
  /** What gets the focus when it has closed, if it isn't what opened it. */
  returnFocus?: () => HTMLElement | null
  onSubmit: () => void
  onClose: () => void
  children: ReactNode
}) {
  const giveFocusBack = useFocusReturn(returnFocus)
  function submit(event: FormEvent) {
    event.preventDefault()
    onSubmit()
  }
  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent
        className="flex max-h-[94vh] flex-col gap-0 p-0 sm:max-w-xl"
        aria-describedby={undefined}
        onInteractOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={giveFocusBack}
      >
        <DialogTitle className="mx-6 pt-6 pb-2">{title}</DialogTitle>
        <form ref={form} noValidate className="flex min-h-0 flex-col" onSubmit={submit}>
          <div className="min-h-0 space-y-6 overflow-y-auto px-6 py-4">{children}</div>
          <div className="space-y-4 border-t px-6 py-4">
            {error && <FieldError>{error}</FieldError>}
            {/* Side by side in a short window, which leaves more of the form in view. */}
            <DialogFooter className="short:flex-row short:*:flex-1">
              {submitLabel && (
                <Button type="submit" variant={danger ? 'destructive' : 'default'} disabled={saving} aria-busy={saving}>
                  {submitIcon}
                  {submitLabel}
                </Button>
              )}
              <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
                {closeLabel}
              </Button>
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
