import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { useAccess } from './access'
import { Cancelled, errorText, type Api } from './api'
import { RESTORING, type EventClient } from './events'

/** Shapes of `/api/backups` (see backend/src/backup/status.rs). */
export type BackupKind = 'regular' | 'before_restore'

export interface BackupInfo {
  name: string
  takenAt: string
  sizeBytes: number
  /** `null` when the file's details can't be read. */
  kind: BackupKind | null
  restoringTakenAt: string | null
  sourceEmpty: boolean
}

/** Asks to open the restore confirmation of a backup. Each click is a new object. */
export interface RestoreRequest {
  name: string
}

export interface BackupStatus {
  folder: string | null
  keepDays: number
  lastSuccessAt: string | null
  lastError: { at: string; code: string } | null
  warning: 'none' | 'no_folder' | 'stale'
  folderReachable: boolean
  restoreNotice: {
    restoredTakenAt: string
    newest: { name: string; takenAt: string; kind: BackupKind } | null
  } | null
  backups: BackupInfo[]
}

const STATUS_CHANGED = 'backups.status_changed'

export interface BackupStatusValue {
  /** `undefined` until the first load. */
  status: BackupStatus | undefined
  /** The first load failed, so nothing is known. */
  failed: boolean
  retry: () => void
  /** Shows a status an API call just returned. */
  setStatus: (status: BackupStatus) => void
  /** A restore was confirmed and the app is about to restart. */
  restoring: boolean
  setRestoring: (restoring: boolean) => void
}

/** Loads the status and keeps it current. Used once, by the provider. */
export function useLiveBackupStatus(
  api: Api,
  client: EventClient,
  reloadCount: number,
): BackupStatusValue {
  const [status, setStatusState] = useState<BackupStatus>()
  const [failed, setFailed] = useState(false)
  const [restoring, setRestoring] = useState(false)
  // Answers to requests older than the newest known status are dropped.
  const latest = useRef(0)

  const setStatus = useCallback((next: BackupStatus) => {
    latest.current += 1
    setStatusState(next)
  }, [])

  const load = useCallback(() => {
    const request = ++latest.current
    api
      .get<BackupStatus>('/api/backups')
      .then((next) => {
        if (request === latest.current) setStatusState(next)
      })
      .catch(() => {
        // With a status on screen, keeps it; the header shows the problem.
        if (request === latest.current) setFailed(true)
      })
  }, [api])

  useEffect(() => {
    load()
    return () => {
      latest.current += 1
    }
  }, [load, reloadCount])

  useEffect(
    () =>
      client.onEvent((event) => {
        if (event.type === STATUS_CHANGED) {
          // Everything but the list, which has to be loaded.
          const changes = event.data as unknown as Omit<BackupStatus, 'backups'>
          setStatusState((current) => ({ ...changes, backups: current?.backups ?? [] }))
          load()
        }
        if (event.type === RESTORING) setRestoring(true)
      }),
    [client, load],
  )

  // Reconnected: in a browser, the page outlives the backend's restart.
  useEffect(() => client.onReloadNeeded(() => setRestoring(false)), [client])

  const retry = useCallback(() => {
    setFailed(false)
    load()
  }, [load])

  return { status, failed: failed && !status, retry, setStatus, restoring, setRestoring }
}

export const BackupStatusContext = createContext<BackupStatusValue | null>(null)

/** The backup status shared by the header, the notice and the screen. */
export function useBackupStatus(): BackupStatusValue {
  const value = useContext(BackupStatusContext)
  if (!value) throw new Error('useBackupStatus must be used inside BackupStatusProvider')
  return value
}

/** The one to suggest on a laptop without data. The list comes newest first. */
export const newestWithData = (backups: BackupInfo[]) =>
  backups.find((backup) => backup.kind !== null && !backup.sourceEmpty)

/** Restores a backup. Until the app restarts, *Restaurando…* covers it. */
export function useRestore() {
  const { api } = useConnection()
  const { setRestoring } = useBackupStatus()
  const { data, approve } = useAccess()
  /** Why the last one was refused. */
  const [error, setError] = useState<string>()

  /** `before` runs first, and its failure also counts as one of the restore. */
  async function restore(name: string, before?: () => Promise<void>) {
    setError(undefined)
    // In the PIN-free mode the pad comes first, so it waits for the answer.
    setRestoring(!data?.pinFree)
    try {
      await before?.()
      await approve(async (pin) => {
        try {
          await api.send('POST', `/api/backups/${encodeURIComponent(name)}/restore`, undefined, pin)
          // Stays on "Restaurando…" until the app restarts.
          setRestoring(true)
        } catch (err) {
          setRestoring(false)
          throw err
        }
      })
    } catch (err) {
      // Also when the restore began: then nothing is left to ask.
      if (err instanceof Cancelled) return
      setRestoring(false)
      setError(errorText(err))
    }
  }

  return { error, restore }
}
