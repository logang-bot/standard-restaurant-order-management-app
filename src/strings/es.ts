/**
 * Every text the user sees, in Spanish (es-BO). Components never contain
 * text literals; the `react/jsx-no-literals` lint rule enforces it.
 */
export const es = {
  appName: 'Pedidos',
  versionLabel: (version: string) => `v${version}`,

  connection: {
    connected: 'Conectado',
    reconnecting: 'Sin conexión, reintentando…',
  },

  theme: {
    useDark: 'Usar tema oscuro',
    useLight: 'Usar tema claro',
  },

  startup: {
    title: 'No se pudo iniciar la aplicación',
    hint: 'Cierre la aplicación y vuelva a abrirla. Si el problema continúa, avise al encargado.',
    errors: {
      database_open_failed: 'No se pudo abrir la base de datos.',
      database_too_new:
        'Los datos fueron creados por una versión más nueva de la aplicación. Instale la versión más reciente para continuar.',
      migration_failed: 'No se pudo actualizar la base de datos. Los datos no se modificaron.',
      server_failed: 'No se pudo iniciar el servidor interno de la aplicación.',
    } as Record<string, string>,
    unknownError: 'Ocurrió un error inesperado al iniciar.',
  },

  /** Text for each API error code (see shared/error-codes.json). */
  errors: {
    unauthorized: 'La conexión con el servidor interno no es válida. Reinicie la aplicación.',
    forbidden_origin: 'Solicitud no permitida.',
    not_found: 'No se encontró lo solicitado.',
    bad_request: 'La solicitud no es válida.',
    internal: 'Ocurrió un error interno. Intente de nuevo.',
    network: 'No hay conexión con el servidor interno.',
    backup_folder_invalid:
      'No se puede guardar en esa carpeta. Compruebe que exista y que se pueda escribir en ella.',
    backup_folder_unavailable:
      'No se encuentra la carpeta de copias. Si es una memoria USB, conéctela e intente de nuevo.',
    backup_in_progress: 'Ya se está haciendo una copia. Espere un momento e intente de nuevo.',
    backup_failed: 'No se pudo hacer la copia. Compruebe que la unidad tenga espacio libre.',
    backup_not_found: 'Esa copia ya no está en la carpeta.',
    backup_invalid: 'La copia está dañada y no se puede restaurar. Los datos actuales no cambiaron.',
    backup_too_new:
      'La copia es de una versión más nueva de la aplicación. Instale la versión más reciente para restaurarla.',
    restore_failed: 'No se pudo restaurar la copia. Los datos actuales no cambiaron.',
  } as Record<string, string>,
  genericError: 'Ocurrió un error. Intente de nuevo.',

  common: {
    close: 'Cerrar',
    cancel: 'Cancelar',
    save: 'Guardar',
    change: 'Cambiar',
  },

  manage: {
    title: 'Administrar',
    backToOrders: 'Volver a pedidos',
  },

  backups: {
    title: 'Copias de seguridad',

    settingsTitle: 'Dónde se guardan',
    folder: 'Carpeta',
    noFolder: 'Ninguna carpeta elegida',
    folderHint:
      'Guarde las copias fuera de esta laptop: en una carpeta sincronizada con la nube o en una memoria USB que no quede siempre conectada.',
    folderUnreachable: 'No se encuentra la carpeta. Si es una memoria USB, conéctela.',
    pickFolder: 'Elegir carpeta…',
    keepDays: 'Días que se guardan',
    days: (n: number) => (n === 1 ? '1 día' : `${n} días`),
    keepDaysRange: 'Un número entero de 2 a 365.',
    keepDaysInvalid: 'Escriba un número entero de 2 a 365.',
    saved: 'Cambios guardados',
    lowerDaysTitle: '¿Guardar menos días?',
    lowerDaysText: (days: number) =>
      `Las copias de hace más de ${days} días se borrarán al hacer la próxima copia.`,

    statusTitle: 'Estado',
    lastSuccess: 'Última copia',
    never: 'Todavía no hay ninguna',
    lastError: (when: string) => `La última copia falló (${when}).`,
    backupNow: 'Hacer copia ahora',
    backingUp: 'Haciendo copia…',
    backupDone: 'Copia hecha',

    listTitle: 'Copias guardadas',
    restoreHint:
      'Restaurar sirve para recuperar datos perdidos o pasar a otra laptop. Para corregir un pedido, use la pantalla de pedidos.',
    empty: 'No hay copias en la carpeta.',
    emptyNoFolder: 'Primero elija una carpeta.',
    beforeRestore: 'Antes de restaurar',
    beforeRestoreNote: (when: string) => `Datos de antes de restaurar la copia del ${when}`,
    unreadable: 'No se puede leer; puede estar dañada',
    restore: 'Restaurar',
    restoreBackup: (when: string) => `Restaurar la copia del ${when}`,

    dialogTitle: (when: string) => `¿Restaurar la copia del ${when}?`,
    dialogReplace: (when: string) =>
      `Los datos actuales se reemplazarán por los de esa copia. Lo registrado después del ${when} ya no estará en la aplicación.`,
    dialogSafety:
      'Primero se guardará una copia de los datos actuales, marcada «Antes de restaurar». Con ella puede deshacer este cambio.',
    dialogRestart: 'La aplicación se reiniciará.',
    restoring: 'Restaurando…',
    restoringHint: 'No apague la laptop. La aplicación se reiniciará sola.',

    warning: {
      no_folder: 'Copias de seguridad sin configurar',
      stale: 'Sin copia de seguridad reciente',
    },

    notice: {
      label: 'Datos restaurados',
      restored: (when: string) => `Está usando los datos de la copia del ${when}.`,
      newer: (when: string) => `Hay una copia más reciente, del ${when}.`,
      newerBeforeRestore: (when: string) =>
        `Hay una copia más reciente, del ${when} (Antes de restaurar).`,
      keep: 'Seguir con estos datos',
      seeBackups: 'Ver copias de seguridad',
      restoreNewest: 'Restaurar la copia más reciente',
    },
  },

  money: {
    symbol: 'Bs',
  },

  dates: {
    months: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
    justNow: 'hace un momento',
    minutesAgo: (n: number) => `hace ${n} min`,
    hoursAgo: (n: number) => `hace ${n} h`,
  },
} as const
