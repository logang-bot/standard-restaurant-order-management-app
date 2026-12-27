import { CircleCheckIcon, FileDownIcon, LoaderCircleIcon, TriangleAlertIcon } from 'lucide-react'
import { LoadFailed } from '@/components/manage/parts'
import { StatusBadge } from '@/components/orders/StatusBadge'
import { Button, READABLE_DISABLED } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { isDesktopApp } from '@/lib/backend'
import { orderLabel, type Order } from '@/lib/orders'
import { useRestaurant } from '@/lib/restaurant'
import { useTicket } from '@/lib/tickets'
import { es } from '@/strings/es'
import { TicketPaper } from './TicketPaper'
import { useSavePdf } from './useSavePdf'

/** The ticket of an order. Only the paper scrolls, so the buttons stay in view.
 *  It takes the focus, so that the arrows scroll it. A click outside doesn't
 *  close it: it can be the second one of the double click that opened it. Nothing
 *  closes it while a PDF is being saved, because it says how that ended. */
export function TicketDialog({
  order,
  today,
  returnFocus,
  onClose,
}: {
  order: Order
  /** The business day. An order of another one says which. */
  today: string | undefined
  /** What gets the focus when it has closed. */
  returnFocus: () => HTMLElement | null
  onClose: () => void
}) {
  const { data: ticket, failed, retry } = useTicket(order.id)
  const { restaurant } = useRestaurant()
  const pdf = useSavePdf(order)
  const text = es.tickets
  return (
    <Dialog open onOpenChange={(open) => !open && !pdf.busy && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[94vh] w-fit flex-col gap-4 sm:max-w-[calc(100%-2rem)]"
        aria-describedby={undefined}
        onInteractOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocus()?.focus({ preventScroll: true })
        }}
      >
        <DialogTitle className="pr-0">{text.of(orderLabel(order, today))}</DialogTitle>
        <div className="flex min-h-0 flex-col gap-6 sm:flex-row">
          {failed ? (
            <div className="w-88 max-w-full">
              <LoadFailed text={text.loadFailed} onRetry={retry} />
            </div>
          ) : (
            <section
              aria-label={text.lines}
              tabIndex={0}
              className="min-h-0 overflow-auto sm:min-w-80 rounded-md bg-muted p-4 outline-none [scrollbar-gutter:stable] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {ticket && <TicketPaper ticket={ticket} />}
            </section>
          )}
          <div className="flex shrink-0 flex-col gap-4 sm:w-52">
            <div className="space-y-2">
              <StatusBadge status={order.status}>{es.orders.today.status[order.status]}</StatusBadge>
              {ticket && <p className="text-muted-foreground">{text.preview(ticket.paperMm)}</p>}
            </div>
            {restaurant?.name === null && (
              <p className="flex gap-2 rounded-md bg-warning-soft px-3 py-2 text-warning-text">
                <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
                {text.noName}
              </p>
            )}
            {isDesktopApp() && !failed && <SavePdf {...pdf} />}
            <Button variant="outline" className={READABLE_DISABLED} disabled={pdf.busy} onClick={onClose}>
              {es.common.close}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Its button isn't disabled while it is busy, or it would lose the focus. What
 *  happened is said here: the app's messages are under the dialog's backdrop. */
function SavePdf({ busy, writingFile, outcome, savePdf }: ReturnType<typeof useSavePdf>) {
  return (
    <div>
      <Button className="w-full" aria-busy={busy} onClick={() => void savePdf()}>
        {writingFile ? <LoaderCircleIcon aria-hidden="true" className="animate-spin" /> : <FileDownIcon aria-hidden="true" />}
        {writingFile ? es.tickets.pdfSaving : es.tickets.pdf}
      </Button>
      <div role="status">
        {outcome?.saved && (
          <p className="mt-2 flex gap-2 font-semibold text-success-text">
            <CircleCheckIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            <span className="min-w-0 wrap-anywhere">{outcome.text}</span>
          </p>
        )}
      </div>
      {outcome && !outcome.saved && (
        <p role="alert" className="mt-2 flex gap-2 font-semibold text-destructive-text">
          <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <span className="min-w-0 wrap-anywhere">{outcome.text}</span>
        </p>
      )}
    </div>
  )
}
