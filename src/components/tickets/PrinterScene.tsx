import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import type { PrintStage } from './usePrintSimulation'

/** A ticket, and the printer that it comes out of once someone prints it. */
export function PrinterScene({
  stage,
  onPaperOut,
  children,
}: {
  stage: PrintStage
  onPaperOut: () => void
  /** The ticket. */
  children: ReactNode
}) {
  const isOpen = stage !== 'ready'
  return (
    <div className="w-fit">
      <Printer isOpen={isOpen} isOn={stage === 'printing'} />
      <div className={cn('overflow-hidden transition-[margin] duration-240', isOpen && '-mt-3')}>
        <div className={cn(stage === 'printing' && 'animate-feed')} onAnimationEnd={onPaperOut}>
          {children}
        </div>
      </div>
    </div>
  )
}

/** Somewhat wider than the paper, which comes out from under it. */
function Printer({ isOpen, isOn }: { isOpen: boolean; isOn: boolean }) {
  return (
    <div
      aria-hidden="true"
      data-open={isOpen}
      className="relative z-1 -mx-2 h-0 overflow-hidden rounded-t-lg rounded-b-sm bg-printer text-printer-foreground opacity-0 ring-1 ring-printer-edge transition-[height,opacity] duration-240 ring-inset data-[open=true]:h-18 data-[open=true]:opacity-100"
    >
      <div className="flex items-center justify-between px-4 pt-4">
        <span className="text-xs font-medium tracking-wider uppercase">{es.tickets.printer}</span>
        <span className={cn('size-2 rounded-full', isOn ? 'animate-blink bg-printer-light' : 'bg-printer-edge')} />
      </div>
      <span className="absolute inset-x-4 bottom-2 h-1.5 rounded-full bg-printer-slot" />
    </div>
  )
}
