import { useState } from 'react'
import { LoadFailed, ScreenHeading } from '@/components/manage/parts'
import { Button } from '@/components/ui/button'
import { useAccess } from '@/lib/access'
import { useRestaurant } from '@/lib/restaurant'
import { es } from '@/strings/es'
import { ConfirmDialog } from './ConfirmDialog'
import { DuplicateWindow } from './DuplicateWindow'
import { OrderOfQueue } from './OrderOfQueue'
import { PinFreeMode } from './PinFreeMode'
import { PinSettings } from './PinSettings'
import { ReservationHours } from './ReservationHours'
import { RestaurantName } from './RestaurantName'
import { TicketSettings } from './TicketSettings'

/** *Ajustes*: the restaurant's name, the ticket, the duplicate warning, the order of the
 *  queue, the hours of the reservations, PIN login, the idle lock, the PIN-free mode and the recovery code. */
export function SettingsScreen() {
  const { data } = useAccess()
  return (
    <div className="mx-auto max-w-3xl space-y-12">
      <ScreenHeading title={es.settings.title} />
      <AboutRestaurant />
      <DuplicateWindow />
      <OrderOfQueue />
      <ReservationHours />
      {data && <PinSettings data={data} />}
      {data && <PinFreeMode data={data} />}
      {data && <RecoveryCode />}
    </div>
  )
}

/** Its name and its ticket: both go on the ticket. */
function AboutRestaurant() {
  const { restaurant, failed, retry, saveName, saveTicket } = useRestaurant()
  if (failed) return <LoadFailed text={es.restaurant.loadFailed} onRetry={retry} />
  if (!restaurant) return null
  return (
    <>
      <RestaurantName saved={restaurant.name} onSave={saveName} />
      <TicketSettings saved={restaurant.ticket} onSave={saveTicket} />
    </>
  )
}

function RecoveryCode() {
  const { newRecoveryCode } = useAccess()
  const [confirming, setConfirming] = useState(false)
  const text = es.settings
  return (
    <section className="space-y-4" aria-labelledby="recovery-code-title">
      <h3 id="recovery-code-title" className="text-section">
        {text.codeTitle}
      </h3>
      <p className="measure">{text.codeText}</p>
      <Button variant="outline" onClick={() => setConfirming(true)}>
        {text.newCode}
      </Button>
      {confirming && (
        <ConfirmDialog
          title={text.confirmTitle}
          action={text.newCode}
          onConfirm={newRecoveryCode}
          onClose={() => setConfirming(false)}
        >
          <p>{text.confirmText}</p>
        </ConfirmDialog>
      )}
    </section>
  )
}
