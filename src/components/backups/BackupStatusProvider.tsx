import type { ReactNode } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { BackupStatusContext, useLiveBackupStatus } from '@/lib/backups'

/** One live backup status for the whole app. */
export function BackupStatusProvider({ children }: { children: ReactNode }) {
  const { api, client, reloadCount } = useConnection()
  const value = useLiveBackupStatus(api, client, reloadCount)
  return <BackupStatusContext.Provider value={value}>{children}</BackupStatusContext.Provider>
}
