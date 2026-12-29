import { useToast } from '@/components/ui/toast'
import type { Draft } from '@/lib/draft'
import { es } from '@/strings/es'
import { useDraft } from './DraftProvider'

/** Says what was done, and which order set aside comes back, if any. */
export function useSayDone() {
  const { next } = useDraft()
  const { showDone } = useToast()
  return (done?: string) => {
    const said = [done, next && backText(next)].filter(Boolean)
    if (said.length > 0) showDone(said.join('. '))
  }
}

const backText = ({ editing, customerName }: Draft) =>
  editing ? es.orders.bar.backEditing(editing.number) : es.orders.bar.back(customerName.trim())
