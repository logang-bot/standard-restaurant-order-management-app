import { useEffect, useState, type FocusEvent } from 'react'
import { isEmpty, newDraft } from '@/lib/draft'
import { useDraft } from './DraftProvider'

/** Whether there is an order to show: one with a dish or a name, one that is being
 *  edited, or one set aside. It doesn't go away while its name is being typed. */
export function useOrderInView() {
  const { draft, waiting, dispatch } = useDraft()
  const [naming, setNaming] = useState(false)
  const inView = naming || waiting > 0 || !isEmpty(draft)
  const { key, service, customerName } = draft
  // Nobody would see that the next order starts to take away, or with spaces.
  const leftSomething = !inView && (service !== 'dine_in' || customerName !== '')
  useEffect(() => {
    if (leftSomething) dispatch({ type: 'finish', key, next: newDraft() })
  }, [leftSomething, key, dispatch])

  return {
    inView,
    nameFocus: {
      onFocus: () => setNaming(true),
      /** When it is another window that takes the focus, the field is still the
       *  active element. */
      onBlur(event: FocusEvent) {
        if (document.activeElement !== event.target) setNaming(false)
      },
    },
  }
}
