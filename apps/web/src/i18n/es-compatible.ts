/** Spanish texts of Ficha → Compatibles (VEH-11). */

const parts = (n: number) => (n === 1 ? '1 repuesto' : `${n} repuestos`);
const vehicles = (n: number) => (n === 1 ? 'al único vehículo' : `a los ${n} vehículos`);

export const esCompatible = {
  tabLabel: 'Compatibles',
  title: 'Repuestos compatibles',
  modelNote: (n: number, model: string) =>
    `La compatibilidad se define por modelo: aplica ${vehicles(n)} ${model}.`,
  searchLabel: 'Buscar',
  searchPlaceholder: 'Código o nombre',
  filterLabel: 'Mostrar',
  filters: {
    all: 'Todos',
    below: 'Solo bajo el mínimo',
    inStock: 'Solo con existencia',
  },
  tableCaption: (model: string) => `Repuestos compatibles con ${model}`,
  columns: {
    code: 'Código interno',
    name: 'Nombre',
    category: 'Categoría',
    stock: 'Existencia',
    min: 'Mínimo',
    status: 'Estado',
    price: 'Precio de lista más bajo',
    actions: 'Acciones',
  },
  states: {
    ok: 'Disponible',
    low: 'Bajo el mínimo',
    out: 'Sin existencia',
  },
  noPrice: 'Sin precio',
  years: (from: number | null, to: number | null) =>
    from === null && to === null
      ? 'Todos los años'
      : from === to
        ? `Solo ${from}`
        : from === null
          ? `Hasta ${to}`
          : to === null
            ? `Desde ${from}`
            : `${from} a ${to}`,
  emptyTitle: (model: string) => `Todavía no hay repuestos compatibles con ${model}`,
  emptyDescription:
    'Agrega del catálogo los repuestos que le sirven a este modelo para verlos aquí con su existencia y precio.',
  emptyReadOnly: 'Cuando alguien con permiso los agregue, aparecerán aquí.',
  noResultsTitle: 'Sin resultados',
  noResultsDescription: 'Ningún repuesto compatible coincide con la búsqueda o el filtro.',
  add: 'Agregar repuestos compatibles',
  remove: 'Quitar de compatibles',
  removeFor: (name: string) => `Quitar ${name} de compatibles`,
  removeTitle: (name: string) => `¿Quitar ${name} de compatibles?`,
  removeMessage: (model: string, n: number) =>
    `Se quita para todo el modelo ${model}: deja de aparecer como compatible ${vehicles(n)} de ese modelo. El repuesto sigue en el catálogo.`,
  removed: 'Repuesto quitado de compatibles',
  dialog: {
    title: 'Agregar repuestos compatibles',
    description: (model: string) =>
      `Elige del catálogo los repuestos que le sirven al modelo ${model}. Los que ya son compatibles no aparecen.`,
    searchLabel: 'Buscar en el catálogo',
    listLabel: 'Repuestos del catálogo',
    selected: (n: number) => (n === 1 ? '1 seleccionado' : `${n} seleccionados`),
    noneLeft: 'Todos los repuestos activos del catálogo ya son compatibles con este modelo.',
    noMatches: 'Ningún repuesto coincide con la búsqueda.',
    yearsLegend: 'Años del modelo (opcional)',
    yearsHint: 'Vacío significa todos los años.',
    yearFrom: 'Desde el año',
    yearTo: 'Hasta el año',
    useVehicleYear: (year: number) => `Usar el año de este vehículo (${year})`,
    summary: (n: number, model: string) =>
      `Se agregarán ${parts(n)} al modelo ${model}. Esto afecta a todos los vehículos de ese modelo.`,
    pickOne: 'Elige al menos un repuesto.',
    reversedYears: 'El año final debe ser igual o posterior al inicial.',
    confirm: (n: number) =>
      n === 0 ? 'Agregar repuestos' : n === 1 ? 'Agregar 1 repuesto' : `Agregar ${n} repuestos`,
    cancel: 'Cancelar',
  },
  added: (added: number, skipped: number) =>
    skipped === 0
      ? `Se agregaron ${parts(added)} compatibles`
      : `Se agregaron ${parts(added)}; ${parts(skipped)} ya eran compatibles`,
};
