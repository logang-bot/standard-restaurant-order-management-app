import { es } from '@/strings/es'

/** While there is no order: how to begin one, and how to mark a dish sold out. */
export function OrderHint() {
  const text = es.orders.bar
  return (
    <div data-hint className="-my-2 flex shrink-0 animate-in flex-wrap gap-x-6 px-2 text-muted-foreground duration-420 fade-in-0">
      <p>{text.empty}</p>
      <p className="any-pointer-coarse:hidden">{text.emptyHint}</p>
      <p className="hidden any-pointer-coarse:block">{text.emptyHintTouch}</p>
    </div>
  )
}
