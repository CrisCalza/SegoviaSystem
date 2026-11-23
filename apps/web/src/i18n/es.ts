/**
 * All UI copy (Spanish, El Salvador). Screens read texts from here; never hard-code them.
 * Functions are used for interpolation and plurals.
 */

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const es = {
  app: {
    name: 'Plataforma Segovia',
    brand: 'Segovia',
    tagline: 'Entregas de última milla y gestión de flota de Transporte Segovia.',
    skipToContent: 'Saltar al contenido',
  },

  common: {
    cancel: 'Cancelar',
    save: 'Guardar',
    saveChanges: 'Guardar cambios',
    create: 'Crear',
    edit: 'Editar',
    delete: 'Eliminar',
    close: 'Cerrar',
    retry: 'Reintentar',
    loading: 'Cargando',
    understood: 'Entendido',
    actions: 'Acciones',
    requiredHint: 'Los campos con * son obligatorios.',
    none: '—',
    all: 'Todos',
  },

  errors: {
    generic: 'Ocurrió un error inesperado. Intenta de nuevo.',
    loadTitle: 'No se pudo cargar la información',
    loadDescription: 'Revisa tu conexión e intenta de nuevo.',
  },

  pagination: {
    label: 'Paginación',
    previous: 'Anterior',
    next: 'Siguiente',
    page: (page: number, total: number) => `Página ${page} de ${total}`,
    range: (from: number, to: number, total: number) => `${from}–${to} de ${total}`,
  },

  nav: {
    label: 'Principal',
    fleets: 'Flotas',
    orders: 'Pedidos',
    reports: 'Reportes',
    comingSoon: 'Próximamente',
    openMenu: 'Abrir menú',
    closeMenu: 'Cerrar menú',
    mainMenu: 'Menú principal',
    signOut: 'Cerrar sesión',
  },

  demo: {
    resetButton: 'Restablecer datos de ejemplo',
    resetTitle: '¿Restablecer datos de ejemplo?',
    resetMessage:
      'Se borrarán todos los cambios y archivos y se volverá a los datos de ejemplo originales. Tu sesión seguirá abierta.',
    resetConfirm: 'Restablecer',
    resetDone: 'Datos de ejemplo restablecidos',
    sampleLoginHint: 'Modo de ejemplo: cualquier correo y contraseña sirven.',
  },

  home: {
    goToFleets: 'Ir a flotas',
    signIn: 'Iniciar sesión',
    designSystem: 'Ver sistema de diseño',
  },

  login: {
    title: 'Iniciar sesión',
    email: 'Correo electrónico',
    password: 'Contraseña',
    submit: 'Entrar',
    invalidEmail: 'Ingresa un correo válido',
    passwordRequired: 'Ingresa tu contraseña',
  },

  notFound: {
    title: 'Página no encontrada',
    description: 'La dirección que buscas no existe.',
    goHome: 'Ir al inicio',
  },

  fleets: {
    title: 'Flotas',
    description: 'Elige una flota para ver sus vehículos.',
    newFleet: 'Nueva flota',
    owner: 'Dueño',
    vehicleCount: (n: number) => plural(n, 'vehículo', 'vehículos'),
    editFleet: (name: string) => `Editar ${name}`,
    deleteFleet: (name: string) => `Eliminar ${name}`,
    emptyTitle: 'Todavía no hay flotas',
    emptyDescription: 'Crea la primera flota para empezar a registrar vehículos.',
    notFoundTitle: 'Flota no encontrada',
    notFoundDescription: 'Puede que se haya eliminado.',
    backToFleets: 'Volver a flotas',
    form: {
      createTitle: 'Nueva flota',
      editTitle: 'Editar flota',
      name: 'Nombre',
      namePlaceholder: 'Flota 3',
      ownerName: 'Dueño',
      ownerPlaceholder: 'Nombre del dueño o empresa',
      description: 'Descripción',
      created: (name: string) => `Flota "${name}" creada`,
      updated: (name: string) => `Flota "${name}" actualizada`,
    },
    delete: {
      title: (name: string) => `¿Eliminar ${name}?`,
      message: 'Esta acción no se puede deshacer.',
      blockedTitle: 'No se puede eliminar esta flota',
      blockedMessage: (name: string, n: number) =>
        `${name} todavía tiene ${plural(n, 'vehículo', 'vehículos')}. Mueve los vehículos a otra flota o elimínalos antes de eliminar la flota.`,
      done: (name: string) => `Flota "${name}" eliminada`,
    },
  },

  vehicles: {
    title: 'Vehículos',
    newVehicle: 'Nuevo vehículo',
    breadcrumbLabel: 'Ruta de navegación',
    changeFleet: 'Cambiar de flota',
    searchLabel: 'Buscar',
    searchPlaceholder: 'Código, placa, marca o modelo',
    statusFilter: 'Estado',
    clearFilters: 'Limpiar filtros',
    sortLabel: 'Ordenar por',
    sortAsc: (column: string) => `${column} (ascendente)`,
    sortDesc: (column: string) => `${column} (descendente)`,
    tableCaption: (fleet: string) => `Vehículos de ${fleet}`,
    emptyFleetTitle: 'Esta flota no tiene vehículos',
    emptyFleetDescription: 'Agrega el primer vehículo de la flota.',
    noResultsTitle: 'Sin resultados',
    noResultsDescription: 'Ningún vehículo coincide con la búsqueda o el filtro.',
    notFoundTitle: 'Vehículo no encontrado',
    notFoundDescription: 'Puede que se haya eliminado.',
    columns: {
      internalCode: 'Código',
      plate: 'Placa',
      brandModel: 'Marca y modelo',
      year: 'Año',
      type: 'Tipo',
      status: 'Estado',
    },
    fields: {
      internalCode: 'Código interno',
      plate: 'Placa',
      vin: 'Número de bastidor (VIN)',
      brand: 'Marca',
      model: 'Modelo',
      year: 'Año',
      color: 'Color',
      type: 'Tipo',
      fuelType: 'Combustible',
      mileageKm: 'Kilometraje (km)',
      status: 'Estado',
      notes: 'Notas',
      fleet: 'Flota',
      circulationCardExpiresOn: 'Vencimiento de la tarjeta de circulación',
    },
    placeholders: {
      internalCode: 'F1-020',
      plate: 'C-123456',
      vin: '17 caracteres',
      brand: 'Isuzu',
      model: 'NPR',
      color: 'Blanco',
    },
    select: 'Selecciona…',
    detail: {
      tabsLabel: 'Secciones del vehículo',
      tabData: 'Datos',
      tabParts: 'Repuestos',
      tabMaintenances: 'Mantenimientos',
      comingSoonTitle: 'Próximamente',
      comingSoonDescription: 'Esta sección estará disponible en una próxima versión.',
      deleteVehicle: 'Eliminar vehículo',
      deleteTitle: (plate: string) => `¿Eliminar el vehículo ${plate}?`,
      deleteMessage:
        'También se borrarán sus repuestos, sus mantenimientos y la foto de la tarjeta de circulación. Esta acción no se puede deshacer.',
      deleted: (plate: string) => `Vehículo ${plate} eliminado`,
      saved: 'Cambios guardados',
      discardChanges: 'Descartar cambios',
      movedFleet: (fleet: string) => `Vehículo movido a ${fleet}`,
    },
    form: {
      createTitle: 'Nuevo vehículo',
      created: (plate: string) => `Vehículo ${plate} creado`,
      sectionGeneral: 'Datos generales',
    },
  },

  circulationCard: {
    title: 'Tarjeta de circulación',
    description: 'Foto o PDF de la tarjeta de circulación.',
    expiry: {
      overdue: (date: string) => `La tarjeta de circulación venció el ${date}.`,
      today: 'La tarjeta de circulación vence hoy.',
      upcoming: (date: string, days: number) =>
        `La tarjeta de circulación vence el ${date} (en ${days} ${days === 1 ? 'día' : 'días'}).`,
      ok: (date: string) => `Vence el ${date}.`,
    },
    empty: 'Todavía no se ha subido la tarjeta de circulación.',
    upload: 'Subir archivo',
    replace: 'Reemplazar',
    remove: 'Eliminar archivo',
    uploaded: 'Tarjeta de circulación guardada',
    removed: 'Archivo eliminado',
    removeTitle: '¿Eliminar la tarjeta de circulación?',
    removeMessage: 'El archivo se borrará de forma permanente.',
    previewAlt: (plate: string) => `Tarjeta de circulación del vehículo ${plate}`,
  },

  /** Shared by every upload (circulation card, part attachments). */
  files: {
    accepted: 'JPG, PNG, WEBP o PDF, hasta 10 MB.',
    uploading: 'Subiendo archivo',
    uploadingNamed: (name: string) => `Subiendo ${name}`,
    openPdf: 'Ver PDF',
    openImage: 'Ver imagen completa',
    preview: 'Vista previa',
    previewOf: (name: string) => `Vista previa de ${name}`,
    download: 'Descargar',
    downloadNamed: (name: string) => `Descargar ${name}`,
    openInNewTab: 'Abrir en otra pestaña',
    loadError: 'No se pudo cargar la vista previa.',
    pdfFallback: 'Tu navegador no puede mostrar el PDF aquí. Descárgalo o ábrelo en otra pestaña.',
    invalidType: 'Tipo de archivo no permitido. Usa JPG, PNG, WEBP o PDF.',
    tooLarge: (maxMb: number) => `El archivo pesa más de ${maxMb} MB.`,
    emptyFile: 'El archivo está vacío.',
  },

  validation: {
    required: 'Este campo es obligatorio',
    maxLength: (n: number) => `Máximo ${n} caracteres`,
    yearRange: (min: number, max: number) => `El año debe estar entre ${min} y ${max}`,
    integer: 'Debe ser un número entero',
    nonNegative: 'Debe ser 0 o mayor',
    number: 'Ingresa un número',
    plateFormat: 'Usa solo letras, números, espacios y guiones',
    vinFormat: 'El VIN tiene 17 caracteres (letras y números, sin I, O ni Q)',
    plateTaken: (plate: string) => `Ya existe un vehículo con la placa ${plate}`,
    internalCodeTaken: (code: string) => `Ya existe un vehículo con el código ${code}`,
    invalidOption: 'Selecciona una opción válida',
    invalidDate: 'Fecha no válida',
  },
} as const;

export type Messages = typeof es;
