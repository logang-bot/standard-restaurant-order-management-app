import { LoadFailed } from '@/components/manage/parts'
import { useMenu, type CategoryColor } from '@/lib/menu'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'

// Written out, because Tailwind only generates the classes it finds.
const DOT: Record<CategoryColor, string> = {
  orange: 'bg-category-orange',
  red: 'bg-category-red',
  mustard: 'bg-category-mustard',
  brown: 'bg-category-brown',
  blue: 'bg-category-blue',
  purple: 'bg-category-purple',
  green: 'bg-category-green',
  pink: 'bg-category-pink',
}

/** A category's colour. Always next to its name, never the only sign. */
export function CategoryDot({ color, className }: { color: CategoryColor; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-color={color}
      className={cn('size-3 shrink-0 rounded-full', DOT[color], className)}
    />
  )
}

/** The menu couldn't be loaded, so nothing is known about it. */
export function MenuLoadFailed() {
  const { retry } = useMenu()
  return <LoadFailed text={es.menu.loadFailed} onRetry={retry} />
}
