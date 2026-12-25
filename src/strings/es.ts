/**
 * Every text the user sees, in Spanish (es-BO). Components never contain
 * text literals; the `react/jsx-no-literals` lint rule enforces it.
 */
export const es = {
  appName: 'Pedidos',
  versionLabel: (version: string) => `v${version}`,

  connection: {
    lost: 'Sin conexión, reintentando…',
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
    category_name_taken: 'Ya existe una categoría con ese nombre.',
    item_name_taken: 'Ya existe un producto con ese nombre en la categoría.',
    category_has_visible_items:
      'La categoría tiene productos visibles. Primero muévalos a otra categoría u ocúltelos.',
    category_hidden: 'La categoría está oculta. Primero muéstrela en Categorías.',
    menu_entry_not_found: 'Esa categoría o ese producto ya no existe.',
  } as Record<string, string>,
  genericError: 'Ocurrió un error. Intente de nuevo.',

  common: {
    close: 'Cerrar',
    cancel: 'Cancelar',
    save: 'Guardar',
    change: 'Cambiar',
    edit: 'Editar',
    retry: 'Reintentar',
    optional: '(opcional)',
  },

  manage: {
    title: 'Administrar',
    backToOrders: 'Volver a pedidos',
  },

  menu: {
    loadFailed: 'No se pudo cargar el menú.',
    saveChanges: 'Guardar cambios',
    name: 'Nombre',
    visible: 'Visible en el menú',
    editEntry: (name: string) => `Editar ${name}`,
    order: 'Orden',
  },

  categories: {
    title: 'Categorías',
    count: (n: number) => (n === 1 ? '1 categoría' : `${n} categorías`),
    new: 'Nueva categoría',
    edit: 'Editar categoría',
    create: 'Crear categoría',
    items: 'Productos',
    hidden: 'Oculta',
    empty: 'Todavía no hay categorías.',
    emptyHint: 'Las categorías agrupan los productos del menú, por ejemplo Sopas o Bebidas.',
    namePlaceholder: 'Ej.: Desayunos',
    nameMissing: 'Escriba el nombre de la categoría.',
    color: 'Color',
    preview: 'Vista previa',
    colors: {
      orange: 'Naranja',
      red: 'Rojo',
      mustard: 'Mostaza',
      brown: 'Café',
      blue: 'Azul',
      purple: 'Morado',
      green: 'Verde',
      pink: 'Rosado',
    },
    created: (name: string) => `Categoría «${name}» creada`,
    saved: (name: string) => `Categoría «${name}» guardada`,
    hiddenDone: (name: string) => `Categoría «${name}» oculta`,
    shownDone: (name: string) => `Categoría «${name}» visible de nuevo`,
  },

  items: {
    title: 'Productos',
    count: (n: number) => (n === 1 ? '1 producto' : `${n} productos`),
    new: 'Nuevo producto',
    edit: 'Editar producto',
    add: 'Agregar al menú',
    all: 'Todos',
    filter: 'Filtrar por categoría',
    showHidden: 'Mostrar ocultos',
    category: 'Categoría',
    price: 'Precio',
    popular: 'Popular',
    today: 'Hoy',
    actions: 'Acciones',
    hidden: 'Oculto',
    available: 'Disponible',
    soldOut: 'Agotado',
    popularOf: (name: string) => `Popular: ${name}`,
    availableOf: (name: string) => `Disponible hoy: ${name}`,
    reorderHint: 'Para cambiar el orden, elija una categoría.',
    noCategories: 'Primero cree una categoría.',
    noCategoriesHint: 'Cada producto va en una categoría, por ejemplo Sopas o Bebidas.',
    openCategories: 'Ir a Categorías',
    noVisibleCategories: 'Todas las categorías están ocultas. Muestre o cree una para agregar productos.',
    empty: 'Todavía no hay productos.',
    emptyHint: 'Agregue el primero para empezar el menú.',
    createFirst: 'Crear el primer producto',
    nothingToList: 'No hay productos para mostrar aquí.',
    namePlaceholder: 'Ej.: Salteña de carne',
    nameMissing: 'Escriba el nombre del producto.',
    pricePlaceholder: '0,00',
    priceInvalid: 'Escriba un precio de 0,01 a 99.999,99, por ejemplo 12,50.',
    description: 'Descripción',
    descriptionPlaceholder: 'Ej.: Masa horneada rellena de carne, papa y arveja.',
    shortName: 'Nombre corto',
    shortNameHint: '(opcional, para la cocina y el ticket)',
    popularToggle: 'Mostrar en Populares',
    availableToggle: 'Disponible hoy',
    created: (name: string) => `«${name}» agregado al menú`,
    saved: (name: string) => `«${name}» guardado`,
    hiddenDone: (name: string) => `«${name}» ya no aparece en el menú`,
    shownDone: (name: string) => `«${name}» vuelve a aparecer en el menú`,
  },

  /** For screen readers while a row is moved. */
  reorder: {
    handle: (name: string) => `Mover ${name}`,
    role: 'fila que se puede mover',
    instructions:
      'Presione espacio para levantar la fila, las flechas para moverla y espacio otra vez para soltarla. Escape cancela.',
    lifted: (name: string, place: number, total: number) =>
      `${name} levantado. Posición ${place} de ${total}.`,
    moved: (name: string, place: number, total: number) => `${name}: posición ${place} de ${total}.`,
    dropped: (name: string, place: number, total: number) =>
      `${name} quedó en la posición ${place} de ${total}.`,
    cancelled: (name: string) => `Movimiento cancelado. ${name} volvió a su lugar.`,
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
