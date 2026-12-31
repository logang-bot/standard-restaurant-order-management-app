import { EmptyState } from '@/components/manage/parts'
import { CategoryDot } from '@/components/menu/parts'
import { formatMoney } from '@/lib/money'
import type { Sales } from '@/lib/sales'
import { formatCount, hourBars, shareText, timelineBars } from '@/lib/salesText'
import { es } from '@/strings/es'
import { BarTable } from './BarTable'
import { CancelledCard, hasManyReasons } from './CancelledCard'
import { ColumnChart } from './ColumnChart'
import { DishTable } from './DishTable'
import { Figures } from './Figures'
import { SalesCard } from './parts'

const text = es.sales

/** The sales of the days in view. */
export function SalesReport({ sales, onRefused }: { sales: Sales; onRefused: () => void }) {
  if (sales.orders + sales.cancelled.orders === 0) {
    return <EmptyState title={sales.from === sales.today ? es.orders.today.empty : text.none} />
  }
  const cancelled = <CancelledCard cancelled={sales.cancelled} days={sales} onRefused={onRefused} />
  return (
    <>
      <Figures sales={sales} />
      {sales.orders === 0 ? cancelled : <Parts sales={sales} cancelled={cancelled} />}
    </>
  )
}

/** What the sales are made of. The services go where they leave both columns at a
 *  similar height. */
function Parts({ sales, cancelled }: { sales: Sales; cancelled: React.ReactNode }) {
  const { timeline, hours, dishes, categories } = sales
  const period = `${sales.from} ${sales.to}`
  const services = <Services sales={sales} />
  const servicesGoLeft = hasManyReasons(sales.cancelled)
  return (
    <>
      {timeline && (
        <ColumnChart
          title={timeline.unit === 'day' ? text.byDay : text.byMonth}
          unit={timeline.unit === 'day' ? text.day : text.month}
          period={period}
          bars={timelineBars(timeline)}
        />
      )}
      <ColumnChart title={text.byHour} unit={text.hour} period={period} bars={hourBars(hours)} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-6">
          <Categories sales={sales} />
          {servicesGoLeft && services}
        </div>
        <div className="space-y-6">
          {!servicesGoLeft && services}
          {cancelled}
        </div>
      </div>
      <DishTable dishes={dishes} categories={categories} />
    </>
  )
}

function Categories({ sales: { categories, totalCentavos } }: { sales: Sales }) {
  return (
    <SalesCard title={text.byCategory}>
      <BarTable
        label={text.byCategory}
        headings={[text.category, text.share, text.quantity, text.amount]}
        rows={categories.map((category) => ({
          key: category.id,
          name: category.name,
          mark: <CategoryDot color={category.color} />,
          share: category.totalCentavos / totalCentavos,
          numbers: [
            shareText(category.totalCentavos, totalCentavos),
            formatCount(category.quantity),
            formatMoney(category.totalCentavos),
          ],
        }))}
      />
    </SalesCard>
  )
}

function Services({ sales: { services, totalCentavos } }: { sales: Sales }) {
  const both = [
    { name: text.dineIn, amount: services.dineIn },
    { name: text.takeaway, amount: services.takeaway },
  ]
  return (
    <SalesCard title={text.service}>
      <BarTable
        label={text.service}
        headings={[<span className="sr-only">{text.service}</span>, text.orders, text.amount]}
        rows={both.map(({ name, amount }) => ({
          key: name,
          name,
          share: amount.totalCentavos / totalCentavos,
          numbers: [formatCount(amount.orders), formatMoney(amount.totalCentavos)],
        }))}
      />
    </SalesCard>
  )
}
