import { useState } from 'react'
import { LoadFailed } from '@/components/manage/parts'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldError } from '@/components/ui/form'
import { useAccess, type Employee } from '@/lib/access'
import { errorText } from '@/lib/api'
import { es } from '@/strings/es'

/** *¿Quién está atendiendo?* Nothing can be used until someone answers. The app
 *  puts `bg-entry` below the header, which stays in view: this has no backdrop,
 *  and is never so tall that it reaches the header. */
export function WhoIsWorking({
  onChoose,
  onManage,
}: {
  onChoose: (employee: Employee) => Promise<void>
  onManage: () => void
}) {
  const { data, retry } = useAccess()
  const [error, setError] = useState<string>()
  const text = es.access

  async function choose(employee: Employee) {
    setError(undefined)
    try {
      await onChoose(employee)
    } catch (err) {
      setError(errorText(err))
    }
  }

  return (
    <Dialog open>
      <DialogContent
        showCloseButton={false}
        backdrop={false}
        className="flex max-h-[calc(100vh-16rem)] flex-col sm:max-w-xl"
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="px-0">{text.whoIsWorking}</DialogTitle>
          {data && <DialogDescription>{text.whoIsWorkingHint}</DialogDescription>}
        </DialogHeader>
        {data ? (
          // The padding keeps the focus outline from being cut.
          <ul className="-mx-2 grid min-h-0 gap-3 overflow-y-auto p-2 sm:grid-cols-2">
            {data.employees.filter((employee) => employee.active).map((employee) => (
              <li key={employee.id}>
                <Button
                  variant="outline"
                  className="h-auto min-h-18 w-full flex-col items-start gap-0 px-6 py-3 text-left whitespace-normal"
                  onClick={() => void choose(employee)}
                >
                  <span className="text-lg wrap-anywhere">{employee.name}</span>
                  <span className="text-muted-foreground">{text.roles[employee.role]}</span>
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <LoadFailed text={text.loadFailed} onRetry={retry} />
        )}
        {error && <FieldError>{error}</FieldError>}
        <DialogFooter className="items-center *:h-10 *:w-auto">
          <Button variant="outline" onClick={onManage}>
            {es.manage.title}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
