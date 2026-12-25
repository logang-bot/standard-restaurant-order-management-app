import * as React from "react"
import { CircleCheckIcon, TriangleAlertIcon, XIcon } from "lucide-react"

import { es } from "@/strings/es"

/** How long a confirmation stays. */
export const TOAST_MS = 3000

interface Toast {
  id: number
  kind: "done" | "error"
  text: string
}

interface ToastValue {
  /** Confirms something; goes away by itself. */
  showDone: (text: string) => void
  /** Reports a failure outside a form; stays until closed. */
  showError: (text: string) => void
}

const ToastContext = React.createContext<ToastValue | null>(null)

/** One message at a time at the bottom of the window. A new one replaces it. */
function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = React.useState<Toast>()

  const value = React.useMemo<ToastValue>(() => {
    const show = (kind: Toast["kind"], text: string) =>
      setToast((current) => ({ id: (current?.id ?? 0) + 1, kind, text }))
    return {
      showDone: (text) => show("done", text),
      showError: (text) => show("error", text),
    }
  }, [])

  React.useEffect(() => {
    if (toast?.kind !== "done") return
    const timer = setTimeout(() => setToast(undefined), TOAST_MS)
    return () => clearTimeout(timer)
  }, [toast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-6 z-40 flex justify-center">
        {/* Always in the page, so screen readers announce the text when it appears. */}
        <div role="status">
          {toast?.kind === "done" && (
            <ToastBox key={toast.id}>
              <CircleCheckIcon aria-hidden="true" className="size-5 shrink-0 text-toast-success" />
              <p className="min-w-0 wrap-anywhere">{toast.text}</p>
            </ToastBox>
          )}
        </div>
        {toast?.kind === "error" && (
          <ToastBox key={toast.id} role="alert">
            <TriangleAlertIcon aria-hidden="true" className="size-5 shrink-0 text-toast-error" />
            <p className="min-w-0 wrap-anywhere">{toast.text}</p>
            <button
              type="button"
              onClick={() => setToast(undefined)}
              className="-my-1 -mr-2 flex size-10 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-toast-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-toast-foreground"
            >
              <XIcon aria-hidden="true" className="size-5" />
              <span className="sr-only">{es.common.close}</span>
            </button>
          </ToastBox>
        )}
      </div>
    </ToastContext.Provider>
  )
}

function ToastBox(props: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="toast"
      className="pointer-events-auto flex max-w-xl items-center gap-3 rounded-lg bg-toast px-4 py-3 font-semibold text-toast-foreground shadow-lg duration-200 animate-in fade-in-0 slide-in-from-bottom-4"
      {...props}
    />
  )
}

function useToast(): ToastValue {
  const value = React.useContext(ToastContext)
  if (!value) throw new Error("useToast must be used inside ToastProvider")
  return value
}

export { ToastProvider, useToast }
