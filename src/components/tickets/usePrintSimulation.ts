import { useState } from 'react'
import { reducedMotion } from '@/lib/motion'

/** `ready` again only when the ticket is opened again: the printer stays. */
export type PrintStage = 'ready' | 'printing' | 'done'

/** *Imprimir* while there is no printer: only what it would look like. Nothing is
 *  sent or recorded. The change `ticket-printing` replaces it. */
export function usePrintSimulation() {
  const [stage, setStage] = useState<PrintStage>('ready')
  return {
    stage,
    print: () => setStage(reducedMotion() ? 'done' : 'printing'),
    paperIsOut: () => setStage('done'),
  }
}
