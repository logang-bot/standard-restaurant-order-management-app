import { CheckIcon, ChevronDownIcon, UserIcon } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { useAccess, type Employee } from '@/lib/access'
import { errorText } from '@/lib/api'
import { es } from '@/strings/es'

type Choose = (employee: Employee) => Promise<void>

/** The current user's name in the header, and the list to switch. */
export function UserMenu({ onChoose }: { onChoose: Choose }) {
  const { user } = useAccess()
  // A list left open doesn't come back after a lock or a switch.
  return user && <Menu key={user.id} user={user} onChoose={onChoose} />
}

function Menu({ user, onChoose }: { user: Employee; onChoose: Choose }) {
  const { data } = useAccess()
  const { showError } = useToast()
  const [open, setOpen] = useState(false)

  async function choose(employee: Employee) {
    setOpen(false)
    if (employee.id === user.id) return
    try {
      await onChoose(employee)
    } catch (err) {
      showError(errorText(err))
    }
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button variant="outline" title={es.access.switchUser} className="has-[>svg]:pr-3 has-[>svg]:pl-1">
          <span aria-hidden="true" className="grid size-7.5 place-items-center rounded-full bg-gold text-gold-foreground">
            <UserIcon className="size-4" />
          </span>
          <span className="max-w-20 truncate lg:max-w-48">{user.name}</span>
          <ChevronDownIcon aria-hidden="true" className="size-4" />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={8}
          aria-label={es.access.switchUser}
          className="z-50 flex max-h-(--radix-popover-content-available-height) w-72 flex-col overflow-y-auto rounded-lg border bg-popover p-2 text-popover-foreground shadow-lg duration-200 outline-none animate-in fade-in-0"
        >
          <p aria-hidden="true" className="px-3 py-2 text-muted-foreground">
            {es.access.whoIsWorking}
          </p>
          {data?.employees.filter((employee) => employee.active).map((employee) => (
            <Button
              key={employee.id}
              variant="ghost"
              aria-current={employee.id === user.id || undefined}
              className="h-auto min-h-12 justify-between gap-3 px-3 py-2 text-left whitespace-normal"
              onClick={() => void choose(employee)}
            >
              <span className="min-w-0">
                <span className="block wrap-anywhere">{employee.name}</span>
                <span className="block text-muted-foreground">
                  {es.access.roles[employee.role]}
                </span>
              </span>
              {employee.id === user.id && <CheckIcon aria-hidden="true" className="text-primary" />}
            </Button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
