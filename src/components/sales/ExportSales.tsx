import { FileSpreadsheetIcon } from 'lucide-react'
import { SaveFile } from '@/components/SaveFile'
import { isCode } from '@/lib/api'
import { hasOrders, type Days, type Sales } from '@/lib/sales'
import type { SalesLock } from '@/lib/salesLock'
import { failure, useSaveFile, type FileToSave } from '@/lib/useSaveFile'
import { es } from '@/strings/es'

const text = es.sales.file
const LOOK = {
  icon: FileSpreadsheetIcon,
  texts: text,
  variant: 'outline',
  className: 'flex min-w-0 flex-1 basis-48 flex-col items-end',
} as const

/** The Excel file of the sales. Its state is for whoever outlives the button, which
 *  isn't in the page while the sales are locked. A refusal for lack of access is no
 *  error to show: it locks them. */
export function useExport(lock: SalesLock) {
  return useSaveFile((err) => {
    if (isCode(err, 'pin_required')) return void lock.refused()
    return isCode(err, 'manage_locked') ? undefined : failure(err)
  })
}

/** *Exportar a Excel*, for the days in view. Without any order there is nothing to
 *  export, but a file that is being made still says so. */
export function ExportSales({ sales, file }: { sales: Sales | undefined; file: ReturnType<typeof useExport> }) {
  return (
    <SaveFile
      {...LOOK}
      saving={file}
      isOffered={file.writingFile || (sales !== undefined && hasOrders(sales))}
      onSave={() => sales && void file.saveFile(excelOf(sales))}
    />
  )
}

const excelOf = ({ from, to }: Days): FileToSave => ({
  name: text.name(from, to),
  route: '/api/sales/export',
  body: { from, to },
  texts: text,
})
