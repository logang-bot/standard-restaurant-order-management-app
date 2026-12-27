import { save } from '@tauri-apps/plugin-dialog'
import { useRef, useState } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { useAccess } from '@/lib/access'
import { errorText, type Api } from '@/lib/api'
import type { Order } from '@/lib/orders'
import { es } from '@/strings/es'

/** What happened with the last PDF. */
export interface Outcome {
  saved: boolean
  text: string
}

interface Progress {
  writingFile: boolean
  outcome?: Outcome
}

const NOT_STARTED: Progress = { writingFile: false }
const NOBODY_WORKING: Outcome = { saved: false, text: es.tickets.nobody }

/** Asks where to save the ticket of an order as a PDF, and has the backend
 *  write it there. */
export function useSavePdf(order: Order) {
  const { api } = useConnection()
  const { user } = useAccess()
  const [progress, setProgress] = useState(NOT_STARTED)
  const { busy, run } = useOneAtATime()
  const saveIt = async () => {
    setProgress(NOT_STARTED)
    const outcome = user ? await choosePlaceAndWrite(api, order, () => setProgress({ writingFile: true })) : NOBODY_WORKING
    setProgress({ writingFile: false, outcome })
  }
  return { ...progress, busy, savePdf: () => run(saveIt) }
}

/** Runs nothing while something is running. A ref tells, because state is too
 *  late to stop the second click of a double click. */
function useOneAtATime() {
  const [busy, setBusy] = useState(false)
  const running = useRef(false)

  async function run(work: () => Promise<void>) {
    if (running.current) return
    setBusy((running.current = true))
    await work()
    setBusy((running.current = false))
  }
  return { busy, run }
}

/** `undefined` when no place was chosen. */
async function choosePlaceAndWrite(
  api: Api,
  order: Order,
  onChosen: () => void,
): Promise<Outcome | undefined> {
  try {
    const path = await choosePlace(order)
    if (!path) return undefined
    onChosen()
    const written = await api.send<{ file: string }>('POST', `/api/orders/${order.id}/ticket/pdf`, { path })
    return { saved: true, text: es.tickets.pdfSaved(written.file) }
  } catch (err) {
    return { saved: false, text: errorText(err) }
  }
}

const choosePlace = ({ businessDay, number }: Order) =>
  save({
    title: es.tickets.choosePlace,
    defaultPath: es.tickets.fileName(businessDay, number),
    filters: [{ name: es.tickets.pdfFiles, extensions: ['pdf'] }],
  })
