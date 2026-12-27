import { ConfirmDialog } from '@/components/settings/ConfirmDialog'
import { useToast } from '@/components/ui/toast'
import { useMenu, type MenuItem } from '@/lib/menu'
import { es } from '@/strings/es'
import { tileId } from './DishTile'
import { useDraft } from './DraftProvider'

/** Asks before marking a dish sold out, or available again. */
export function SoldOutDialog({ item, onClose }: { item: MenuItem; onClose: () => void }) {
  const { change } = useMenu()
  const { lines, dispatch } = useDraft()
  const { showDone } = useToast()
  const text = es.orders.mark
  const { id, name, soldOut } = item
  // What an order being edited already had stays: the kitchen counts on it.
  const line = lines.find((line) => line.itemId === id)
  const removed = soldOut || !line ? 0 : Math.max(0, line.quantity - line.kept)

  async function confirm() {
    await change('PUT', `/api/menu/items/${id}/sold-out`, { soldOut: !soldOut })
    if (line && removed > 0) dispatch({ type: 'limit', itemId: id, quantity: line.kept })
    if (soldOut) showDone(text.availableDone(name))
    else showDone(removed > 0 ? text.soldOutRemoved(name) : text.soldOutDone(name))
  }

  return (
    <ConfirmDialog
      title={soldOut ? text.availableTitle(name) : text.soldOutTitle(name)}
      action={soldOut ? text.availableConfirm : text.soldOutConfirm}
      onConfirm={confirm}
      onClose={onClose}
      returnFocus={() => document.getElementById(tileId(id))}
    >
      <p>{soldOut ? text.availableText : text.soldOutText}</p>
      {removed > 0 && <p className="font-semibold">{text.soldOutRemoves(removed)}</p>}
    </ConfirmDialog>
  )
}
