import { useState } from 'react'
import { LoadFailed } from '@/components/manage/parts'
import { useAccess } from '@/lib/access'
import { useBackupStatus, type BackupStatus } from '@/lib/backups'
import { useRestaurant, type Restaurant } from '@/lib/restaurant'
import { es } from '@/strings/es'
import { FolderStep } from './FolderStep'
import { ManagerStep } from './ManagerStep'
import { NameStep } from './NameStep'
import { RestoreStep } from './RestoreStep'
import { StartStep } from './StartStep'

const STEPS = ['start', 'name', 'folder', 'manager'] as const
type StepId = (typeof STEPS)[number]

type Place =
  | { step: StepId }
  /** Restoring, and where *Atrás* leads. */
  | { step: 'restore'; from: StepId; confirm?: string }

/** The first step whose data is missing. */
function firstStep({ name, hasData }: Restaurant, { folder }: BackupStatus): StepId {
  if (!hasData && !name) return 'start'
  if (!name) return 'name'
  if (!folder) return 'folder'
  return 'manager'
}

/** In place of the orders and Administrar until there is a manager. Nothing
 *  records that it was finished: the data says so. */
export function SetupScreen() {
  const { restaurant, failed, retry, saveName } = useRestaurant()
  const backups = useBackupStatus()
  return (
    <main className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto bg-entry p-8">
      {restaurant && backups.status ? (
        <Steps restaurant={restaurant} status={backups.status} saveName={saveName} />
      ) : (
        (failed || backups.failed) && (
          <LoadFailed
            text={es.setup.loadFailed}
            onRetry={() => {
              retry()
              backups.retry()
            }}
          />
        )
      )}
    </main>
  )
}

function Steps({
  restaurant,
  status,
  saveName,
}: {
  restaurant: Restaurant
  status: BackupStatus
  saveName: (name: string) => Promise<void>
}) {
  const { manage, openManage } = useAccess()
  // Worked out once: saving a step, here or in another window, moves nobody.
  const [first] = useState(() => firstStep(restaurant, status))
  const [place, setPlace] = useState<Place>({ step: first })
  const { hasData } = restaurant
  const go = (step: StepId) => setPlace({ step })

  /** Every save needs manager access, which needs no PIN until there is a
   *  manager. Asked for on the click, as a second one would end the first. */
  async function allowSaving() {
    if (manage === 'open') return
    const enter = await openManage()
    enter()
  }

  const at = STEPS.indexOf(place.step as StepId)
  const previous = STEPS[at - 1]
  const onBack =
    previous && !(previous === 'start' && hasData) ? () => go(previous) : undefined
  // `start` isn't counted, so each step's place in the list is its number.
  const number = first === 'manager' ? undefined : at

  switch (place.step) {
    case 'start':
      return (
        <StartStep
          onFresh={() => go('name')}
          onRestore={() => setPlace({ step: 'restore', from: 'start' })}
        />
      )
    case 'restore':
      return (
        <RestoreStep
          status={status}
          confirm={place.confirm}
          allowSaving={allowSaving}
          onBack={() => go(place.from)}
          onFresh={() => go('name')}
        />
      )
    case 'name':
      return (
        <NameStep
          number={number}
          name={restaurant.name}
          onSave={async (name) => {
            await allowSaving()
            await saveName(name)
          }}
          onBack={onBack}
          onNext={() => go('folder')}
        />
      )
    case 'folder':
      return (
        <FolderStep
          number={number}
          status={status}
          hasData={hasData}
          allowSaving={allowSaving}
          onRestore={(confirm) => setPlace({ step: 'restore', from: 'folder', confirm })}
          onBack={onBack}
          onNext={() => go('manager')}
        />
      )
    case 'manager':
      return (
        <ManagerStep
          number={number}
          missing={hasData || first === 'manager'}
          allowSaving={allowSaving}
          onBack={onBack}
        />
      )
  }
}
