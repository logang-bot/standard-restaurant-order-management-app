import { es } from '@/strings/es'

/** Shown instead of the app when the backend could not start. */
export function StartupError({ code }: { code: string }) {
  return (
    <main role="alert" className="flex min-h-screen items-center justify-center bg-entry p-8">
      <div className="max-w-lg space-y-3 glass rounded-xl bg-glass p-8 shadow-lg">
        <h1 className="text-section">{es.startup.title}</h1>
        <p>{es.startup.errors[code] ?? es.startup.unknownError}</p>
        <p className="text-muted-foreground">{es.startup.hint}</p>
      </div>
    </main>
  )
}
