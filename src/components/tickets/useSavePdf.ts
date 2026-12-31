import { useAccess } from '@/lib/access'
import type { Order } from '@/lib/orders'
import { useSaveFile, type FileToSave } from '@/lib/useSaveFile'
import { es } from '@/strings/es'

const text = es.tickets

/** Gives the ticket of an order as a PDF. Someone has to be working, because it
 *  is recorded who did it. */
export function useSavePdf(order: Order) {
  const { user } = useAccess()
  const { saveFile, refuse, ...saving } = useSaveFile()
  return { ...saving, savePdf: () => void (user ? saveFile(pdfOf(order)) : refuse(text.nobody)) }
}

const pdfOf = ({ id, businessDay, number }: Order): FileToSave => ({
  name: text.fileName(businessDay, number),
  route: `/api/orders/${id}/ticket/pdf`,
  texts: { choosePlace: text.choosePlace, kind: text.pdfFiles, saved: text.pdfSaved, downloaded: text.pdfDownloaded },
})
