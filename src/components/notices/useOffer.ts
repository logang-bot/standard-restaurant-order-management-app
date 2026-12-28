import { useEffect, useState } from 'react'

/** Something that can be undone until a time. Then it goes away by itself,
 *  whether or not it is in view. */
export function useOffer<T>() {
  const [offer, setOffer] = useState<{ value: T; until: number }>()
  useEffect(() => {
    if (!offer) return
    const timer = setTimeout(() => setOffer(undefined), offer.until - Date.now())
    return () => clearTimeout(timer)
  }, [offer])
  return [offer, setOffer] as const
}
