import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Modifier,
  type UniqueIdentifier,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { GripVerticalIcon } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'

const vertical: Modifier = ({ transform }) => ({ ...transform, x: 0 })

/**
 * Lets the rows of a table be reordered by a handle, with the mouse or the
 * keyboard. `children` draws the table in the order it is given, with a
 * {@link SortableRow} for each entry.
 *
 * `onMove` saves the move: `beforeId` is the entry that now follows, or `null`
 * at the end. The new order shows at once; when `onMove` settles, the order of
 * `entries` counts again, so a failed move goes back by itself.
 */
export function SortableRows<T extends { id: number; name: string }>({
  entries,
  onMove,
  children,
}: {
  entries: T[]
  onMove: (id: number, beforeId: number | null) => Promise<void>
  children: (entries: T[]) => ReactNode
}) {
  const [moved, setMoved] = useState<number[]>()
  const lastMove = useRef(0)
  const sensors = useSensors(
    // A few pixels of movement, so a click on the handle isn't a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  // By place in the dropped order; an entry added meanwhile goes last.
  const placeOf = ({ id }: T) => (moved!.includes(id) ? moved!.indexOf(id) : moved!.length)
  const shown = moved ? [...entries].sort((a, b) => placeOf(a) - placeOf(b)) : entries
  const ids = shown.map(({ id }) => id)

  const nameOf = (id: UniqueIdentifier) => shown.find((entry) => entry.id === id)?.name ?? ''
  const place = (id: UniqueIdentifier) => ids.indexOf(Number(id)) + 1

  async function drop({ active, over }: DragEndEvent) {
    if (!over || over.id === active.id) return
    const id = Number(active.id)
    const order = arrayMove(ids, ids.indexOf(id), ids.indexOf(Number(over.id)))
    const move = ++lastMove.current
    setMoved(order)
    await onMove(id, order[order.indexOf(id) + 1] ?? null)
    if (move === lastMove.current) setMoved(undefined)
  }

  const text = es.reorder
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[vertical]}
      onDragEnd={(event) => void drop(event)}
      accessibility={{
        screenReaderInstructions: { draggable: text.instructions },
        announcements: {
          onDragStart: ({ active }) => text.lifted(nameOf(active.id), place(active.id), ids.length),
          onDragOver: ({ active, over }) =>
            over ? text.moved(nameOf(active.id), place(over.id), ids.length) : undefined,
          onDragEnd: ({ active, over }) =>
            text.dropped(nameOf(active.id), place((over ?? active).id), ids.length),
          onDragCancel: ({ active }) => text.cancelled(nameOf(active.id)),
        },
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {children(shown)}
      </SortableContext>
    </DndContext>
  )
}

/** A table row whose first cell is the handle. */
export function SortableRow({
  entry,
  className,
  children,
  ...props
}: React.ComponentProps<'tr'> & { entry: { id: number; name: string } }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: entry.id, attributes: { roleDescription: es.reorder.role } })
  return (
    <tr
      ref={setNodeRef}
      style={{
        transform: transform ? `translate3d(0, ${Math.round(transform.y)}px, 0)` : undefined,
        transition,
      }}
      className={cn(className, isDragging && 'relative z-10 bg-accent')}
      {...props}
    >
      <td className="w-12 py-2 pl-2">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={es.reorder.handle(entry.name)}
          className="flex size-10 cursor-grab touch-none items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring active:cursor-grabbing"
        >
          <GripVerticalIcon aria-hidden="true" className="size-5" />
        </button>
      </td>
      {children}
    </tr>
  )
}
