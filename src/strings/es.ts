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
  } as Record<string, string>,
  genericError: 'Ocurrió un error. Intente de nuevo.',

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
