import { formatMoney } from '@/lib/money'
import type { Sales } from '@/lib/sales'
import { formatCount } from '@/lib/salesText'
import { es } from '@/strings/es'

const text = es.sales

/** How much was sold, and what the amounts are. The total is the largest. */
export function Figures({ sales: { totalCentavos, orders, averageCentavos } }: { sales: Sales }) {
  return (
    <section
      aria-label={text.figures}
      className="flex flex-wrap items-center justify-between gap-x-12 gap-y-4 rounded-lg border bg-card p-6 shadow-sm"
    >
      <dl className="flex flex-wrap items-end gap-x-12 gap-y-4">
        <Figure name={text.total} className="text-page font-medium">
          {formatMoney(totalCentavos)}
        </Figure>
        <Figure name={text.orders} className="text-2xl">
          {formatCount(orders)}
        </Figure>
        <Figure name={text.average} className="text-2xl">
          {averageCentavos === null ? text.noAverage : formatMoney(averageCentavos)}
        </Figure>
      </dl>
      <p className="max-w-[48ch] flex-[1_1_20rem] text-muted-foreground">{text.explained}</p>
    </section>
  )
}

function Figure({ name, className, children }: { name: string; className: string; children: string }) {
  return (
    <div>
      <dt className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{name}</dt>
      <dd className={className}>{children}</dd>
    </div>
  )
}
