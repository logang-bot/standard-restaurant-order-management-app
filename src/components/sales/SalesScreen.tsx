import { LoaderCircleIcon } from 'lucide-react'
import { useEffect, useEffectEvent, useState } from 'react'
import { LoadFailed, ScreenHeading } from '@/components/manage/parts'
import { useAccess } from '@/lib/access'
import { useSales, type Choice, type Sales } from '@/lib/sales'
import { useSalesLock, type SalesLock } from '@/lib/salesLock'
import { daysText } from '@/lib/salesText'
import { useSlow } from '@/lib/slow'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { ExportSales, useExport } from './ExportSales'
import { PeriodPicker } from './PeriodPicker'
import { SalesLocked } from './SalesLocked'
import { SalesReport } from './SalesReport'

const text = es.sales

/** *Ventas*: how much was sold in a period, and of what. The period stays while
 *  Administrar is open, also while the sales are locked, and so does what is known
 *  of the file that is being made. */
export function SalesScreen({ inView }: { inView: boolean }) {
  const [choice, setChoice] = useState<Choice>('today')
  const lock = useSalesLock(inView)
  const { data: access } = useAccess()
  const { data, failed, waiting, refusal, retry } = useSales(lock.open ? choice : undefined)
  useRefusal(refusal, lock)
  const file = useExport(lock)
  const isSlow = useSlow(waiting)
  const shown = failed ? undefined : data
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <ScreenHeading title={text.title} count={(shown || isSlow) && <DaysInView sales={shown} isLoading={isSlow} />} />
      {!lock.open && access?.pinFree && <SalesLocked onAskPin={lock.askPin} />}
      {lock.open && (
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
          <PeriodPicker choice={choice} shown={data} takesFocus={lock.withPin} onChoose={setChoice} />
          <ExportSales sales={shown} file={file} />
        </div>
      )}
      {failed && <LoadFailed text={text.loadFailed} onRetry={retry} />}
      {shown && (
        <div aria-busy={isSlow} className={cn('space-y-6 transition-opacity', isSlow && 'opacity-50')}>
          <SalesReport sales={shown} onRefused={lock.refused} />
        </div>
      )}
    </div>
  )
}

/** Locks the sales when the backend asks for the PIN again. */
function useRefusal(refusal: string | undefined, lock: SalesLock) {
  const refused = useEffectEvent(lock.refused)
  useEffect(() => {
    if (refusal === 'pin_required') refused()
  }, [refusal])
}

/** They are of the figures below, also while other ones load. */
function DaysInView({ sales, isLoading }: { sales: Sales | undefined; isLoading: boolean }) {
  return (
    <span role="status" className="flex flex-wrap items-center justify-center gap-x-2">
      {sales && daysText(sales)}
      {isLoading && (
        <span className="inline-flex items-center gap-1.5 text-foreground">
          <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin" />
          {text.loading}
        </span>
      )}
    </span>
  )
}
