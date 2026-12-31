import type { OrderStatus } from '@/lib/orders'
import type { ReservationStatus, Shift } from '@/lib/reservations'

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
    manage_locked: 'Administrar está bloqueado. Ingrese el PIN de un encargado e intente de nuevo.',
    pin_required: 'Hace falta el PIN.',
    pin_wrong: 'PIN incorrecto. Intente de nuevo.',
    pin_locked: 'Demasiados intentos. Espere 30 segundos.',
    recovery_code_wrong: 'El código no es correcto.',
    employee_name_taken: 'Ya hay un empleado activo con ese nombre.',
    last_manager: 'Tiene que quedar al menos un encargado activo.',
    first_manager_needed: 'Primero cree al encargado.',
    manager_needs_pin: 'Un encargado necesita un PIN.',
    employee_not_found: 'Ese empleado ya no está disponible.',
    session_required: 'Elija quién está atendiendo e intente de nuevo.',
    order_duplicate: 'Ya hay un pedido parecido.',
    order_key_used: 'Este pedido ya estaba registrado.',
    order_item_unavailable: 'Un producto del pedido ya no está disponible. Revise el pedido.',
    order_total_changed: 'Cambió un precio. Revise el total e intente de nuevo.',
    order_not_editable: 'Este pedido ya no se puede cambiar.',
    order_changed: 'El pedido cambió en otra ventana.',
    order_status_changed: 'El pedido ya había cambiado.',
    order_undo_expired: 'Ya pasó el tiempo para deshacerlo.',
    order_not_found: 'Ese pedido ya no existe.',
    ticket_pdf_failed:
      'No se pudo guardar el PDF. Compruebe que la carpeta exista y que el archivo no esté abierto en otro programa.',
    sales_export_failed:
      'No se pudo guardar el archivo. Compruebe que la carpeta exista y que el archivo no esté abierto en otro programa.',
    table_name_taken: 'Ya hay otra mesa con ese nombre.',
    table_has_reservations: 'La mesa tiene reservas. Primero cambie de mesa esas reservas.',
    table_not_found: 'Esa mesa ya no existe.',
    reservation_table_unavailable: 'Una de las mesas ya no está libre.',
    reservation_outside_hours: 'A esa hora no se toman reservas.',
    hours_leave_reservations_out: 'Hay reservas que quedan fuera de este horario.',
    reservation_key_used: 'Esta reserva ya se había guardado.',
    reservation_not_editable: 'Esta reserva ya no se puede cambiar.',
    reservation_changed: 'La reserva cambió en otra ventana.',
    reservation_status_changed: 'La reserva ya había cambiado.',
    reservation_undo_expired: 'Ya pasó el tiempo para deshacerlo.',
    reservation_not_found: 'Esa reserva ya no existe.',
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
    secondsLeft: (n: number) => `(${n})`,
  },

  manage: {
    title: 'Administrar',
    backToOrders: 'Volver a pedidos',
  },

  /** The first start, until there is a manager. */
  setup: {
    loadFailed: 'No se pudieron cargar los datos de la aplicación.',
    back: 'Atrás',
    continue: 'Continuar',
    stepOf: (n: number) => `Paso ${n} de 3`,

    startTitle: '¿Cómo quiere empezar?',
    startText: 'La aplicación todavía no tiene datos en esta laptop.',
    fresh: 'Empezar de cero',
    freshHint: 'Para un restaurante que todavía no usa la aplicación.',
    restore: 'Restaurar una copia',
    restoreHint: 'Para seguir con los datos de otra laptop. Necesita la carpeta o la memoria USB con las copias.',

    searchTitle: '¿Dónde están las copias?',
    searchText: 'Si están en una memoria USB, conéctela primero.',
    searchHint: 'Las copias nuevas también se guardarán en esa carpeta.',
    searchMissing: 'Elija la carpeta con las copias.',
    search: 'Buscar copias',
    foundTitle: 'Hay una copia para restaurar',
    found: (when: string) => `La copia más reciente con datos es del ${when}.`,
    restoreFound: 'Restaurar esta copia',
    otherCopy: 'Elegir otra copia',
    otherFolder: 'Elegir otra carpeta',
    listTitle: 'Elija la copia',
    nothingTitle: 'No hay copias con datos en esa carpeta',
    nothingText: 'Elija otra carpeta o empiece de cero.',

    nameTitle: '¿Cómo se llama el restaurante?',
    nameText: 'Puede cambiarlo después en Ajustes.',

    folderTitle: '¿Dónde se guardan las copias de seguridad?',
    folderText: 'Con ellas se recuperan los datos si la laptop se daña o se pierde.',
    folderMissing: 'Elija una carpeta, o déjela para más tarde.',
    later: 'Elegir más tarde',
    older: (when: string) => `Esa carpeta ya tiene copias con datos. La más reciente es del ${when}.`,
    olderHint:
      'Si son de este restaurante, puede restaurarlas. Para empezar de cero es mejor otra carpeta, porque las copias antiguas se irán borrando.',
    restoreOlder: 'Restaurar esa copia',
    skipOlder: 'Continuar sin restaurar',

    managerTitle: 'Cree al encargado',
    managerText: 'Con su PIN podrá cambiar el menú, los empleados y los ajustes en Administrar.',
    noManager: 'No hay ningún encargado activo. Cree uno para seguir usando la aplicación.',
    managerPlaceholder: 'Ej.: Marcelo Rojas',
    managerNameMissing: 'Escriba el nombre del encargado.',
    createManager: 'Crear encargado',
  },

  /** What the restaurant says about itself, in the setup and in Ajustes. */
  restaurant: {
    title: 'Restaurante',
    loadFailed: 'No se pudieron cargar los datos del restaurante.',
    saved: 'Nombre guardado',
    name: 'Nombre del restaurante',
    namePlaceholder: 'Ej.: Pensión Doña Rosa',
    nameMissing: 'Escriba el nombre del restaurante.',
  },

  access: {
    whoIsWorking: '¿Quién está atendiendo?',
    whoIsWorkingHint: 'Toque su nombre para continuar.',
    loadFailed: 'No se pudo cargar la lista de empleados.',
    switchUser: 'Cambiar de usuario',
    roles: { receptionist: 'Recepción', manager: 'Encargado' },

    pinOf: (name: string) => `PIN de ${name}`,
    pinOfHint: 'Ingrese su PIN de 4 dígitos.',
    createPin: 'Cree su PIN',
    createPinHint: (name: string) => `${name}, elija 4 dígitos. Se le pedirán cada vez que entre.`,
    repeatPin: 'Repita su PIN',
    repeatPinHint: 'Ingrese los mismos 4 dígitos otra vez.',
    pinsDiffer: 'Los PIN no coinciden. Empiece de nuevo.',
    managerPin: 'PIN de encargado',
    managerPinHint: 'Administrar necesita el PIN de un encargado.',
    actionPinHint: 'Esta acción necesita el PIN de un encargado.',
    lockedHint: 'Administrar se bloqueó por falta de uso. Todo sigue como lo dejó.',
    typed: (n: number) => `${n} de 4 dígitos`,
    checking: 'Comprobando…',
    deleteDigit: 'Borrar',
    pinRight: 'PIN correcto',
    openingManage: 'Abriendo Administrar…',

    hiddenTitle: 'Pantalla oculta',
    hiddenHint: 'Toque cualquier tecla o haga clic para seguir donde estaba.',

    forgotPin: 'Olvidé mi PIN',
    recoverTitle: 'Recuperar el acceso',
    recoverHint:
      'Use el código de recuperación que anotó. Después de usarlo se mostrará uno nuevo.',
    code: 'Código de recuperación',
    codePlaceholder: 'Ej.: K7QF-9XHM-2RTW',
    codeMissing: 'Escriba el código de recuperación.',
    manager: 'Encargado',
    managerMissing: 'Elija al encargado que tendrá el PIN nuevo.',
    recoverSubmit: 'Cambiar PIN y entrar',
    recoverForAction: 'Cambiar PIN',
    recoveredForAction: 'PIN cambiado. Ingrese el PIN nuevo para terminar.',

    codeTitle: 'Anote el código de recuperación',
    codeText:
      'Si ningún encargado recuerda su PIN, este código es la única forma de entrar a Administrar. No se volverá a mostrar.',
    codeKeep: 'Guárdelo en un lugar seguro, lejos de la laptop.',
    codeDone: 'Ya lo anoté',
  },

  /** The order view: the menu, the order bar and today's orders. */
  orders: {
    popular: 'Populares',
    categories: 'Categorías del menú',
    dishes: 'Productos',
    find: 'Buscar producto',
    findPlaceholder: 'Buscar…',
    noMatch: (text: string) => `Ningún producto coincide con «${text}».`,
    noMatchHint: 'Pulse Esc para limpiar la búsqueda.',
    useAsCustomer: (text: string) => `Usar «${text}» como nombre del cliente`,
    noDishes: 'Todavía no hay productos en el menú.',
    noDishesHint: 'Agréguelos en Administrar → Productos.',
    soldOut: 'Agotado',
    inOrder: (n: number) => `${n} en el pedido`,

    /** Marking a dish sold out, or available again. */
    mark: {
      soldOutTitle: (name: string) => `¿Marcar «${name}» como agotado?`,
      soldOutText: 'Se verá en gris y no se podrá agregar a los pedidos hasta mañana.',
      soldOutRemoves: (n: number) => `También se quitará del pedido actual (${n}×).`,
      soldOutConfirm: 'Marcar agotado',
      soldOutDone: (name: string) => `«${name}» marcado como agotado`,
      soldOutRemoved: (name: string) => `«${name}» marcado como agotado y quitado del pedido`,
      availableTitle: (name: string) => `¿«${name}» vuelve a estar disponible?`,
      availableText: 'Se podrá agregar de nuevo a los pedidos.',
      availableConfirm: 'Sí, disponible',
      availableDone: (name: string) => `«${name}» disponible de nuevo`,
      /** On a tile, for the mouse. */
      soldOutHelp: 'Clic derecho para marcarlo agotado',
      availableHelp: 'Clic derecho para volver a ofrecerlo',
    },

    bar: {
      title: 'Pedido nuevo',
      customer: 'Cliente',
      customerPlaceholder: 'Nombre del cliente',
      customerMissing: 'Falta el nombre',
      lines: 'Pedido',
      count: (n: number) => (n === 1 ? '1 producto' : `${n} productos`),
      above: (n: number) => `${n} más arriba`,
      below: (n: number) => `${n} más abajo`,
      empty: 'Elija los productos para agregarlos al pedido',
      emptyHint: 'Clic derecho en un producto para marcarlo agotado',
      emptyHintTouch: 'Mantenga presionado uno para marcarlo agotado',
      /** What to do about a dish that can't be sold any more. */
      remove: (name: string, editing: boolean) => `Quite «${name}» para ${editing ? 'guardar' : 'registrar'}`,
      lower: (name: string, kept: number) => `Baje «${name}» a ${kept} para guardar`,
      service: '¿Para comer aquí o para llevar?',
      services: { dine_in: 'Para comer aquí', takeaway: 'Para llevar' },
      hidden: 'Ya no está en el menú',
      addOne: (name: string) => `Agregar uno: ${name}`,
      removeOne: (name: string) => `Quitar uno: ${name}`,
      tooManyLines: 'Un pedido puede tener hasta 50 productos distintos.',

      addNote: (name: string) => `Agregar nota: ${name}`,
      editNote: (name: string) => `Editar nota: ${name}`,
      note: (name: string) => `Nota para ${name}`,
      notePlaceholder: 'Ej.: sin cebolla',
      noteSuggestions: ['sin cebolla', 'sin llajua', 'poco picante', 'sin hielo'],
      removeNote: 'Quitar nota',

      registerEmpty: 'Registrar pedido',
      register: (total: string) => `Registrar · ${total}`,
      registering: 'Registrando…',
      registered: (number: number, name: string) => `Pedido #${number} de ${name} registrado`,
      undo: 'Deshacer pedido',
      undone: (number: number) => `Pedido #${number} deshecho. Ya puede corregirlo.`,
      clear: 'Vaciar',
      cleared: 'Pedido vaciado',
      undoClear: 'Deshacer',
      /** Orders set aside. One can be an edit, so it doesn't say «sin registrar». */
      waiting: (n: number) =>
        n === 1
          ? 'Hay otro pedido sin terminar: vuelve después de este'
          : `Hay ${n} pedidos sin terminar: vuelven después de este`,
      back: (name: string) => (name ? `Vuelve el pedido de ${name}` : 'Vuelve el pedido que estaba sin terminar'),
      backEditing: (number: number) => `Vuelve el pedido #${number}`,
      /** When the backend doesn't answer. */
      notRegistered: 'No se pudo registrar el pedido. No se perdió nada: pulse «Registrar» otra vez.',
      notSaved: 'No se pudieron guardar los cambios. Pulse «Guardar cambios» otra vez.',
      notUndone: (number: number) =>
        `No se pudo deshacer el pedido #${number}. Pulse «Deshacer pedido» otra vez.`,

      editing: (number: number) => `Editando el pedido #${number}`,
      save: (total: string) => `Guardar cambios · ${total}`,
      saving: 'Guardando…',
      saved: (number: number) => `Cambios del pedido #${number} guardados`,
      discard: 'Descartar',
      alreadySaved: (number: number) =>
        `Este pedido ya estaba registrado como #${number}. Revise los cambios y guárdelos.`,
      conflicts: {
        changed: (number: number) =>
          `El pedido #${number} cambió mientras lo editaba. Estos cambios ya no se pueden guardar.`,
        notEditable: (number: number) =>
          `El pedido #${number} ya no se puede cambiar. Estos cambios no se guardaron.`,
      },
    },

    /** Taking an order to its next status, and back. */
    moves: {
      steps: {
        new: 'Empezar a preparar',
        preparing: 'Marcar listo',
        ready: 'Marcar entregado',
      } as Partial<Record<OrderStatus, string>>,
      // `order` is its number, with the date when it is of another day.
      stepOf: (step: string, order: string) => `${step}: pedido ${order}`,
      moved: (order: string, status: OrderStatus): string => `Pedido ${order}: ${es.orders.today.status[status]}`,
      undo: 'Deshacer',
      changed: (order: string) => `El pedido ${order} ya había cambiado. Revise cómo está ahora.`,
      /** When the backend doesn't answer. The move can have been saved, and
       *  then trying again would be the step after it. */
      notMoved: (order: string, from: OrderStatus, to: OrderStatus): string => {
        const { status } = es.orders.today
        return `No se pudo pasar el pedido ${order} a «${status[to]}». Si sigue como «${status[from]}», intente de nuevo.`
      },
      /** It stays longer than *Deshacer*, so it doesn't say to press it. */
      notUndone: (order: string, status: OrderStatus): string =>
        `No se pudo deshacer. Revise si el pedido ${order} sigue como «${es.orders.today.status[status]}».`,
    },

    cancel: {
      more: 'Más opciones',
      moreOf: (order: string) => `Más opciones del pedido ${order}`,
      title: (order: string) => `Anular el pedido ${order}`,
      text: 'Un pedido anulado no se puede recuperar. Su número no se vuelve a usar. El ticket queda como anulado.',
      reason: 'Motivo',
      reasonPlaceholder: 'Elija uno o escríbalo',
      reasons: ['El cliente se fue', 'Pedido repetido', 'Error al registrar', 'Cambió de pedido'],
      reasonMissing: 'Elija o escriba un motivo',
      confirm: 'Anular pedido',
      back: 'Volver',
      done: (order: string) => `Pedido ${order} anulado`,
      /** When the backend doesn't answer. */
      notSent: (order: string) =>
        `No se pudo anular el pedido ${order}. El motivo sigue aquí: pulse «Anular pedido» otra vez.`,
    },

    duplicate: {
      title: '¿Es un pedido repetido?',
      items: (number: number, who: string, when: string) =>
        `El pedido #${number} tiene exactamente los mismos productos. Lo registró ${who} ${when}.`,
      customer: (name: string, number: number, who: string, when: string) =>
        `Ya hay un pedido para «${name}» (#${number}). Lo registró ${who} ${when}.`,
      show: 'Ver pedido existente',
      registerAnyway: 'Registrar de todos modos',
    },

    today: {
      title: 'Pedidos de hoy',
      inProgress: (n: number) => (n === 1 ? '1 en curso' : `${n} en curso`),
      empty: 'Todavía no hay pedidos hoy.',
      /** The day has orders, but all of them finished. */
      noneInProgress: 'No hay pedidos en curso.',
      loadFailed: 'No se pudieron cargar los pedidos de hoy.',
      next: 'Siguiente',
      finished: 'Terminados',
      find: 'Buscar por nombre o número',
      leaveSearch: 'Borrar búsqueda',
      results: 'Resultados',
      noMatch: (text: string) => `Ningún pedido coincide con «${text}».`,
      more: 'Hay más pedidos. Escriba más del nombre para encontrarlos.',
      searchFailed: 'No se pudieron buscar los pedidos.',
      number: (n: number) => `#${n}`,
      by: (name: string) => `por ${name}`,
      quantity: (n: number) => `${n}×`,
      /** After the number, for an order of another day. */
      day: (date: string) => `· ${date}`,
      edit: (number: number) => `Editar el pedido #${number}`,
      undone: 'Deshecho al registrar',
      delivered: (when: string) => `Entregado ${when}`,
      reason: (reason: string) => `Motivo: ${reason}`,
      status: {
        new: 'Nuevo',
        preparing: 'Preparando',
        ready: 'Listo',
        delivered: 'Entregado',
        cancelled: 'Anulado',
      },
    },
  },

  /** The ticket of an order. The words printed on it come from the backend
   *  (backend/src/tickets/labels.rs). */
  tickets: {
    title: 'Talonarios',
    todayIs: (day: string) => `Hoy, ${day}`,
    issuedCount: (n: number) => (n === 1 ? '1 emitido' : `${n} emitidos`),
    voidCount: (n: number) => (n === 1 ? '1 anulado' : `${n} anulados`),
    dayFailed: 'No se pudieron cargar los talonarios de ese día.',
    none: 'No hay pedidos en este día.',

    noGaps: 'Sin saltos en la numeración',
    missing: (gaps: { from: number; to: number }[]): string => {
      const parts = gaps.map(({ from, to }) => (from === to ? `${from}` : `del ${from} al ${to}`))
      if (parts.length === 1) return gaps[0]!.from === gaps[0]!.to ? `Falta el número ${parts[0]}` : `Faltan los números ${parts[0]}`
      return `Faltan los números ${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}`
    },
    missingHint:
      'La aplicación nunca salta un número: esos pedidos se borraron o se dañaron desde fuera de ella. Anote los números que faltan y avise a quien instaló la aplicación.',

    number: 'N°',
    time: 'Hora',
    status: 'Estado',
    total: 'Total',
    issued: 'Emitido',
    voided: 'Anulado',

    see: 'Ver ticket',
    seeOf: (order: string) => `Ver ticket del pedido ${order}`,
    // `order` is its number, with the date when it is of another day.
    of: (order: string) => `Ticket del pedido ${order}`,
    lines: 'Texto del ticket',
    preview: (mm: number) => `Vista previa · papel de ${mm}\u00A0mm`,
    loadFailed: 'No se pudo cargar el ticket.',
    noName: 'Falta el nombre del restaurante. Escríbalo en Administrar → Ajustes.',

    pdf: 'Generar PDF',
    pdfSaving: 'Guardando PDF…',
    pdfFiles: 'PDF',
    choosePlace: 'Guardar el ticket como PDF',
    fileName: (businessDay: string, number: number) => `talonario-${businessDay}-N${number}.pdf`,
    /** Before the name of the file. */
    pdfSaved: 'PDF guardado:',
    pdfDownloaded: 'PDF descargado:',

    /** There is no printer yet, and nobody should wait for a paper. */
    print: 'Imprimir',
    printing: 'Simulando impresión…',
    printer: 'Impresora (simulación)',
    printed: 'Simulación: no salió ningún papel. Todavía no hay una impresora conectada.',
    /** In Administrar, when nobody was chosen before opening it. */
    nobody:
      'Primero elija quién está atendiendo: cierre el ticket y pulse «Volver a pedidos».',
  },

  /** *Administrar → Ventas*. */
  sales: {
    title: 'Ventas',
    periods: 'Fechas',
    period: {
      today: 'Hoy',
      yesterday: 'Ayer',
      this_week: 'Esta semana',
      this_month: 'Este mes',
      last_month: 'Mes pasado',
      range: 'Otras fechas',
    },
    from: 'Desde',
    to: 'Hasta',
    endOf: (end: string, day: string) => `${end}: ${day}`,
    days: (from: string, to: string) => `${from} – ${to}`,
    loading: 'Cargando…',
    loadFailed: 'No se pudieron cargar las ventas de esas fechas.',
    none: 'No hay pedidos en estas fechas.',

    figures: 'Resumen',
    total: 'Total vendido',
    orders: 'Pedidos',
    average: 'Promedio por pedido',
    noAverage: '—',
    /** *Exportar a Excel*. What the file says comes from the backend. */
    file: {
      make: 'Exportar a Excel',
      making: 'Generando archivo…',
      choosePlace: 'Guardar las ventas en Excel',
      kind: 'Excel',
      name: (from: string, to: string) => `ventas-${from === to ? from : `${from}-a-${to}`}.xlsx`,
      /** Before the name of the file. */
      saved: 'Archivo guardado:',
      downloaded: 'Archivo descargado:',
    },

    explained:
      'Suma los pedidos que no se anularon, también los que todavía no se entregaron. La aplicación no registra pagos.',
    /** `count` is `n` as it is written. */
    orderCount: (n: number, count: string) => (n === 1 ? '1 pedido' : `${count} pedidos`),

    byDay: 'Por día',
    byMonth: 'Por mes',
    byHour: 'Por hora',
    day: 'Día',
    month: 'Mes',
    hour: 'Hora',
    sold: 'Vendido',
    hourRange: (from: number, to: number) => `de ${from}:00 a ${to}:00`,
    asTable: 'Ver como tabla',
    asChart: 'Ver como gráfico',
    /** For screen readers: every chart has the same button. */
    viewOf: (view: string, chart: string) => `${view}: ${chart}`,

    byCategory: 'Por categoría',
    category: 'Categoría',
    share: 'Del total',
    quantity: 'Vendidos',
    amount: 'Monto',
    percent: (n: number) => `${n}\u00A0%`,
    underOnePercent: 'menos de 1\u00A0%',

    service: 'Servicio',
    dineIn: 'Para aquí',
    takeaway: 'Para llevar',

    dishes: 'Más vendidos',
    place: 'Puesto',
    dish: 'Producto',
    ordering: 'Orden',
    byQuantity: 'Por cantidad',
    byAmount: 'Por monto',
    seeAll: (n: number) => `Ver todos (${n})`,

    cancelled: 'Anulados',
    noneCancelled: 'Ningún pedido anulado.',
    reasons: 'Motivos',
    otherReasons: 'Otros motivos',
    seeCancelled: 'Ver pedidos',

    /** The list of *Ver pedidos*. */
    cancelledList: {
      title: 'Pedidos anulados',
      of: (days: string, total: string) => `${days} · ${total}`,
      order: 'Pedido',
      customer: 'Cliente y motivo',
      by: 'Lo anuló',
      more: 'Ver más',
      loadFailed: 'No se pudieron cargar los pedidos anulados.',
      moreFailed: 'No se pudieron cargar los siguientes. Intente de nuevo.',
    },

    /** In the PIN-free mode, until a manager enters their PIN. */
    locked: 'Las ventas necesitan el PIN de un encargado.',
    lockedHint: 'Se verán hasta que salga de esta sección o pasen 5 minutos sin uso.',
    see: 'Ver ventas',
  },

  employees: {
    title: 'Empleados',
    count: (n: number) => (n === 1 ? '1 empleado' : `${n} empleados`),
    new: 'Nuevo empleado',
    edit: 'Editar empleado',
    create: 'Crear empleado',
    role: 'Rol',
    pin: 'PIN',
    withPin: 'Con PIN',
    withoutPin: 'Sin PIN',
    inactive: 'Inactivo',
    active: 'Activo',
    activeHint: 'Los empleados inactivos no aparecen en la lista de nombres, y su PIN no abre nada.',
    namePlaceholder: 'Ej.: Ana Quispe',
    nameMissing: 'Escriba el nombre del empleado.',
    pinHint: '(4 dígitos)',
    pinOptionalHint: '(4 dígitos, opcional)',
    newPin: 'PIN nuevo',
    newPinHint: '(4 dígitos; vacío para no cambiarlo)',
    repeatPin: 'Repita el PIN',
    pinInvalid: 'El PIN debe tener 4 dígitos.',
    pinsDiffer: 'Los PIN no coinciden.',
    removePin: 'Quitar el PIN',
    removePinHint: 'Si la aplicación pide PIN, creará uno nuevo la próxima vez que entre.',
    created: (name: string) => `${name} ya puede usar la aplicación`,
    saved: (name: string) => `Cambios de ${name} guardados`,
    deactivated: (name: string) => `${name} ya no aparece en la lista de nombres`,
    reactivated: (name: string) => `${name} vuelve a aparecer en la lista de nombres`,
  },

  settings: {
    title: 'Ajustes',
    pinTitle: 'PIN de los empleados',
    requirePin: 'Pedir PIN para usar la aplicación',
    requirePinHint:
      'Cada empleado ingresa su PIN al abrir la aplicación y al cambiar de usuario. Quien no tenga uno lo crea la primera vez.',
    idleLock: 'Bloquear cuando nadie la usa',
    idleLockHint: 'Vuelve a preguntar quién está atendiendo. No se pierde nada de lo que esté en pantalla.',
    idleMinutes: 'Minutos sin uso',
    minutesRange: 'Un número entero de 1 a 60.',
    idleMinutesInvalid: 'Escriba un número entero de 1 a 60.',
    saved: 'Ajustes guardados',

    /** *Ajustes → Ticket*. */
    ticket: {
      title: 'Ticket',
      text: 'Estos textos salen en todos los tickets, también en los de pedidos anteriores. Para ver cómo quedan, guarde y abra un ticket en Talonarios.',
      saved: 'Cambios del ticket guardados',
      header: 'Encabezado',
      headerHint: '(debajo del nombre del restaurante)',
      headerPlaceholder: 'Ej.: Av. 6 de Agosto 1234\nTel. 2 241 5566',
      footer: 'Pie',
      footerHint: '(al final)',
      footerPlaceholder: 'Ej.: Gracias por su visita',
      limits: 'Hasta 5 líneas y 200 caracteres. Puede quedar vacío.',
      tooLong: 'Escriba hasta 5 líneas y 200 caracteres.',
      paper: 'Ancho del papel',
      mm: (mm: number) => `${mm} mm`,
    },

    duplicatesTitle: 'Pedidos repetidos',
    duplicatesText:
      'Al registrar un pedido con los mismos productos o el mismo cliente que otro reciente, la aplicación pregunta si es el mismo.',
    duplicateMinutes: 'Minutos para avisar de un pedido repetido',

    queueTitle: 'Orden de los pedidos',
    queueText:
      'Cómo se ordena la lista «Pedidos de hoy». Dentro de cada estado, siempre va primero el más antiguo.',
    queueOrders: {
      ready_first: {
        name: 'Listos primero',
        text: 'Los pedidos listos para entregar quedan arriba, siempre a la vista. Ideal si en el mostrador se entregan los pedidos.',
      },
      new_first: {
        name: 'Nuevos primero',
        text: 'Los pedidos por empezar quedan arriba. Ideal si desde el mostrador también se organiza la cocina.',
      },
    },

    pinFree: {
      title: 'Modo sin PIN',
      isOff:
        'Con este modo, Administrar se abre sin PIN. Úselo solo si confía en todas las personas que atienden.',
      isOn: 'La aplicación se usa sin PIN. Solo ver las ventas y algunos cambios, como restaurar una copia, piden el de un encargado. Cuando nadie la usa, la pantalla se oculta, y cualquier tecla o clic la muestra de nuevo.',
      on: 'Activado',
      turnOn: 'Usar sin PIN',
      turnOff: 'Volver a pedir PIN',
      turnedOn: 'Modo sin PIN activado',
      turnedOff: 'Modo sin PIN desactivado',
      minutes: 'Minutos para ocultar la pantalla',
      pinSettings: 'Para usar estos ajustes, primero vuelva a pedir PIN en «Modo sin PIN».',

      onTitle: '¿Usar la aplicación sin PIN?',
      onAnyone: 'Cualquier persona frente a esta laptop podrá:',
      onAnyoneList: [
        'Cambiar el menú, los precios, las mesas y el nombre del restaurante',
        'Agregar, desactivar o reactivar empleados de recepción, y cambiar nombres',
      ],
      onStillNeeded: 'Seguirán necesitando el PIN de un encargado:',
      onStillNeededList: [
        'Ver las ventas',
        'Poner, cambiar o quitar un PIN',
        'Agregar o quitar encargados',
        'Generar un código de recuperación nuevo',
        'Restaurar una copia de seguridad',
        'Cambiar la carpeta o los días de las copias',
        'Desactivar este modo',
      ],
      onHides: (minutes: number) =>
        `Después de ${minutes === 1 ? '1 minuto' : `${minutes} minutos`} sin uso, la pantalla se ocultará, pero cualquier tecla la mostrará de nuevo. Esto no protege la aplicación.`,
      onPinLogin: 'También se apagará «Pedir PIN para usar la aplicación».',

      offTitle: '¿Volver a pedir PIN?',
      offManage:
        'Administrar pedirá el PIN de un encargado cada vez que se abra, y se bloqueará después de 5 minutos sin uso. La pantalla ya no se ocultará.',
      offNames:
        'Para elegir quién está atendiendo seguirá sin hacer falta un PIN. Si también lo quiere ahí, active después «Pedir PIN para usar la aplicación».',
    },

    codeTitle: 'Código de recuperación',
    codeText:
      'Sirve para entrar a Administrar si ningún encargado recuerda su PIN. Si perdió el papel, genere uno nuevo.',
    newCode: 'Generar un código nuevo',
    confirmTitle: '¿Generar un código nuevo?',
    confirmText: 'El código anterior dejará de funcionar.',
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

  reservations: {
    title: 'Reservas',
    /** For screen readers, which would only hear the number. */
    expected: (n: number) => `Reservas: ${n} por llegar hoy`,
    shifts: { lunch: 'Almuerzo', dinner: 'Cena' } as Record<Shift, string>,
    status: {
      booked: 'Reservada',
      arrived: 'Llegó',
      no_show: 'No vino',
      cancelled: 'Cancelada',
    } as Record<ReservationStatus, string>,

    new: 'Nueva reserva',
    find: 'Buscar por nombre o teléfono',
    leaveSearch: 'Borrar búsqueda',
    results: 'Resultados',
    noMatch: (text: string) => `Ninguna reserva coincide con «${text}».`,
    noMatchHint: 'Se busca por nombre o por teléfono, en todos los días.',
    more: 'Hay más reservas. Escriba algo más para encontrarlas.',
    searchFailed: 'No se pudo buscar.',

    todayIs: (day: string) => `Hoy, ${day}`,
    count: (n: number) => (n === 1 ? '1 reserva' : `${n} reservas`),
    people: (n: number) => (n === 1 ? '1 persona' : `${n} personas`),
    unknown: (n: number) => `${n} sin número de personas`,
    dayFailed: 'No se pudieron cargar las reservas de este día.',
    noneToday: 'No hay reservas para hoy.',
    none: 'No hay reservas para este día.',
    closed: 'No se toman reservas este día.',
    closedHint: 'El almuerzo y la cena están desactivados. Se cambia en Horario.',
    noTables: 'Primero hay que agregar las mesas.',
    noTablesHint: 'Cada reserva es para una mesa. Un encargado las agrega en Administrar, con su PIN.',
    addTables: 'Agregar mesas',
    span: (starts: string, ends: string) => `${starts} a ${ends}`,
    dayTime: (time: string, shift: Shift): string => `${time} · ${es.reservations.shifts[shift]}`,
    /** Below the date of the calendar, for one after midnight. */
    nightOf: (day: string) => `noche del ${day}`,
    shiftSpan: (shift: Shift, starts: string, ends: string): string => `${es.reservations.shifts[shift]} de ${starts} a ${ends}`,
    shiftNone: 'Sin reservas.',
    shiftOff: { lunch: 'No se toman reservas para el almuerzo.', dinner: 'No se toman reservas para la cena.' } as Record<Shift, string>,
    noMoreTaken: 'No se toman más reservas',

    time: 'Hora',
    day: 'Día',
    customer: 'Cliente',
    peopleHead: 'Personas',
    tables: 'Mesas',
    statusHead: 'Estado',
    peopleUnknown: 'Sin dato',
    takenBy: (phone: string, name: string) => `${phone} · tomada por ${name}`,
    /** In a narrow window, where they have no column of their own. */
    peopleAt: (people: string, tables: string) => `${people} · ${tables}`,
    outside: 'Fuera de horario',

    arrive: 'Llegó',
    noShow: 'No vino',
    cancel: 'Cancelar reserva',
    change: 'Cambiar',
    startOrder: 'Empezar pedido',
    actionOf: (action: string, name: string) => `${action}: reserva de ${name}`,
    moreActions: 'Más opciones',
    moves: {
      moved: (name: string, status: ReservationStatus): string => `Reserva de ${name}: ${es.reservations.status[status]}`,
      undo: 'Deshacer',
      changed: (name: string) => `La reserva de ${name} ya había cambiado. Revise cómo está ahora.`,
      /** They came late, and their table was given to someone else. */
      noTable: (tables: string) => `No se puede marcar la llegada: ${tables} ya no está libre. Tome otra reserva con otra mesa.`,
      noUndo: (tables: string) => `No se puede deshacer: ${tables} ya no está libre.`,
      /** When the backend doesn't answer: it could have been saved. */
      notMoved: (name: string, status: ReservationStatus): string =>
        `No se pudo marcar la reserva de ${name} como «${es.reservations.status[status]}». Revise cómo está e intente de nuevo.`,
      notUndone: (name: string) => `No se pudo deshacer. Revise cómo está la reserva de ${name}.`,
    },

    hours: {
      change: 'Horario',
      own: (name: string, at: string) => `Horario propio de este día. Lo cambió ${name} el ${at}.`,
      of: (day: string) => `Horario del ${day}`,
      onlyThisDay: 'Solo cambia este día. Las reservas que ya hay no se cancelan.',
      backToUsual: 'Volver al horario habitual',
      starts: 'Desde',
      ends: 'Hasta',
      off: 'No se toman reservas.',
      notATime: 'Escriba una hora como 20:00.',
      endsBefore: (starts: string, dayStart: string) => `Tiene que terminar después de las ${starts}, y a más tardar a las ${dayStart}.`,
      overlap: 'El almuerzo tiene que terminar antes de que empiece la cena.',
      saved: 'Horario guardado',
      savedUsual: 'Horario de reservas guardado',
      leftOutTitle: '¿Guardar este horario?',
      leftOut: (n: number) =>
        n === 1
          ? '1 reserva queda fuera de este horario. No se cancela: hay que llamar a ese cliente.'
          : `${n} reservas quedan fuera de este horario. No se cancelan: hay que llamar a esos clientes.`,
      firstDay: (day: string) => `La primera es del ${day}.`,
      leftOutTag: (n: number) => `En la lista de Reservas ${n === 1 ? 'dirá' : 'dirán'} «Fuera de horario».`,
      saveAnyway: 'Guardar igual',
      usualTitle: 'Horario de reservas',
      usualText: 'A qué horas se toman reservas todos los días. Para cambiar un solo día, abra ese día en Reservas.',
      loadFailed: 'No se pudo cargar el horario de reservas.',
    },

    form: {
      change: 'Cambiar reserva',
      save: 'Reservar',
      back: 'Volver',
      name: 'Nombre del cliente',
      nameMissing: 'Escriba el nombre del cliente.',
      phone: 'Teléfono',
      phonePlaceholder: 'Ej.: 70712345',
      phoneMissing: 'Escriba el teléfono, con al menos 7 números.',
      timePlaceholder: 'Ej.: 20:00',
      chooseTime: 'Elegir la hora',
      timeList: 'Lista de horas',
      dayClosed: 'Ese día no se toman reservas. Elija otro día.',
      dayOver: 'Ese día ya terminó. Elija otro día.',
      outside: (time: string, hours: string) => `A las ${time} no se toman reservas. Ese día hay ${hours}.`,
      hoursOf: (shifts: string[]) => shifts.join(' y ').toLowerCase(),
      readBack: (day: string, time: string, shift: Shift): string => `${day}, ${time} · ${es.reservations.shifts[shift]}`,
      nightOf: (day: string) => `Es la noche del ${day}.`,
      passed: 'Esa hora ya pasó. Puede guardarla igual.',
      people: 'Personas',
      peopleInvalid: 'Un número entero de 1 a 200, o nada si no lo dijo.',
      tables: 'Mesas sin reserva',
      timeFirst: 'Primero escriba la hora.',
      dayFirst: 'Primero elija otro día.',
      validTimeFirst: 'Aparecen con una hora en la que se toman reservas.',
      seats: (n: number) => (n === 1 ? '1 lugar' : `${n} lugares`),
      /** For screen readers. */
      table: (name: string, seats: number): string => `${name}, ${es.reservations.form.seats(seats)}`,
      fits: (seats: number): string => `Caben todos: ${es.reservations.form.seats(seats)}.`,
      seatsMissing: (n: number) => (n === 1 ? 'Falta 1 lugar.' : `Faltan ${n} lugares.`),
      joinTables: (n: number) => `Ninguna mesa libre tiene ${n} lugares: elija más de una.`,
      tablesMissing: 'Elija al menos una mesa.',
      tooManyTables: 'Una reserva tiene 20 mesas como máximo.',
      lost: (tables: string[], noneChosen: boolean): string => {
        const isOne = tables.length === 1
        const names = isOne ? tables[0] : `${tables.slice(0, -1).join(', ')} y ${tables.at(-1)}`
        const what = `${names} ya no ${isOne ? 'está libre' : 'están libres'} a esa hora.`
        return noneChosen ? `${what} Elija ${isOne ? 'otra' : 'otras'}.` : what
      },
      full: { lunch: 'No queda ninguna mesa para ese almuerzo.', dinner: 'No queda ninguna mesa para esa cena.' } as Record<Shift, string>,
      tryAnother: { lunch: 'Pruebe otro día o la cena.', dinner: 'Pruebe otro día o el almuerzo.' } as Record<Shift, string>,
      tryAnotherDay: 'Pruebe otro día.',
      note: 'Nota',
      notePlaceholder: 'Ej.: cumpleaños, silla para bebé',
      taken: (name: string) => `Reserva de ${name} tomada`,
      saved: (name: string) => `Reserva de ${name} guardada`,
      notSaved: 'No hubo respuesta, así que es posible que la reserva no se haya guardado. Inténtelo otra vez: nunca se guarda dos veces.',
      alreadySaved: 'Esta reserva ya se había guardado antes de estos cambios. Guárdelos para actualizarla.',
      gone: 'Esta reserva cambió en otra ventana, así que no se guardó nada. Cierre y vuelva a abrirla.',
    },
  },

  /** The restaurant's tables, only for the reservations. */
  tables: {
    title: 'Mesas',
    count: (n: number) => (n === 1 ? '1 mesa' : `${n} mesas`),
    new: 'Nueva mesa',
    edit: 'Editar mesa',
    create: 'Crear mesa',
    seats: 'Lugares',
    seatCount: (n: number) => (n === 1 ? '1 lugar' : `${n} lugares`),
    visible: 'Visible',
    empty: 'Todavía no hay mesas.',
    emptyHint: 'Hacen falta para tomar reservas: cada una es para una mesa o más. Los pedidos no las usan.',
    loadFailed: 'No se pudieron cargar las mesas.',
    namePlaceholder: 'Ej.: Mesa 4',
    nameMissing: 'Escriba el nombre de la mesa.',
    seatsInvalid: 'Los lugares van de 1 a 50, sin decimales.',
    reservedOn: (day: string) => `Está reservada para el ${day}. Primero cambie de mesa sus reservas.`,
    created: (name: string) => `Mesa «${name}» creada`,
    saved: (name: string) => `Mesa «${name}» guardada`,
    hiddenDone: (name: string) => `Mesa «${name}» oculta`,
    shownDone: (name: string) => `Mesa «${name}» visible de nuevo`,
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
    shortNameHint: '(opcional, para la cocina)',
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
    dialogAccess:
      'También volverán los empleados, los PIN, los ajustes de PIN y el código de recuperación que había en esa fecha.',
    dialogSafety:
      'Primero se guardará una copia de los datos actuales, marcada «Antes de restaurar». Con ella puede deshacer este cambio.',
    dialogNoData:
      'Para entrar a Administrar hará falta el PIN de un encargado de esa copia, o su código de recuperación.',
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
    monthNames: [
      'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre',
      'diciembre',
    ],
    /** From Monday. */
    weekdays: ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'],
    monthOf: (month: number, year: number): string => `${es.dates.monthNames[month]} ${year}`,
    fullDay: (weekday: string, date: number, month: number): string =>
      `${weekday} ${date} de ${es.dates.monthNames[month]}`,

    today: 'Hoy',
    dayBefore: 'Día anterior',
    dayAfter: 'Día siguiente',
    chooseDay: (day: string) => `Elegir el día: ${day}`,
    calendar: 'Calendario',
    monthBefore: 'Mes anterior',
    monthAfter: 'Mes siguiente',

    justNow: 'hace un momento',
    minutesAgo: (n: number) => `hace ${n} min`,
    hoursAgo: (n: number) => `hace ${n} h`,
  },
} as const
