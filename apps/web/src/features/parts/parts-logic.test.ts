import { describe, expect, it } from 'vitest';
import type { PartWithStats } from '@/domain';
import { parsePartListParams } from './usePartListParams';
import { queryParts, type PartListQuery } from './part-query';
import { lineTotalCents, lineTotalUsd, summarizeParts } from './part-totals';
import { partFormSchema, type PartFormInput } from './schemas';

const valid: PartFormInput = {
  name: ' Filtro de aceite ',
  partNumber: '',
  purchasedFrom: 'Repuestos Ejemplo Norte',
  purchasedOn: '',
  quantity: '1',
  unitCostUsd: '',
  notes: '',
};

function firstErrors(input: Partial<PartFormInput>) {
  const result = partFormSchema.safeParse({ ...valid, ...input });
  const errors: Record<string, string> = {};
  for (const issue of result.error?.issues ?? []) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}

describe('partFormSchema', () => {
  it('trims, converts numbers and turns empty optional fields into null', () => {
    expect(partFormSchema.parse(valid)).toEqual({
      name: 'Filtro de aceite',
      partNumber: null,
      purchasedFrom: 'Repuestos Ejemplo Norte',
      purchasedOn: null,
      quantity: 1,
      unitCostUsd: null,
      notes: null,
    });
    expect(
      partFormSchema.parse({
        ...valid,
        quantity: '4,5',
        unitCostUsd: '28.50',
        purchasedOn: '2026-11-01',
      }),
    ).toMatchObject({ quantity: 4.5, unitCostUsd: 28.5, purchasedOn: '2026-11-01' });
  });

  it('requires name and where it was bought', () => {
    const errors = firstErrors({ name: '  ', purchasedFrom: '' });
    expect(errors.name).toBe('Este campo es obligatorio');
    expect(errors.purchasedFrom).toBe('Este campo es obligatorio');
  });

  it('requires a quantity greater than 0 with at most 2 decimals', () => {
    expect(firstErrors({ quantity: '' }).quantity).toBe('Este campo es obligatorio');
    expect(firstErrors({ quantity: '0' }).quantity).toBe('La cantidad debe ser mayor que 0');
    expect(firstErrors({ quantity: '-2' }).quantity).toBe('La cantidad debe ser mayor que 0');
    expect(firstErrors({ quantity: 'dos' }).quantity).toBe('Ingresa un número');
    expect(firstErrors({ quantity: '1.255' }).quantity).toBe('Usa como máximo 2 decimales');
    expect(firstErrors({ quantity: '0.25' }).quantity).toBeUndefined();
  });

  it('accepts an empty cost or a cost of 0 or more', () => {
    expect(firstErrors({ unitCostUsd: '0' }).unitCostUsd).toBeUndefined();
    expect(firstErrors({ unitCostUsd: '-1' }).unitCostUsd).toBe('El costo debe ser 0 o mayor');
    expect(firstErrors({ unitCostUsd: '12.345' }).unitCostUsd).toBe('Usa como máximo 2 decimales');
    expect(firstErrors({ unitCostUsd: 'abc' }).unitCostUsd).toBe('Ingresa un número');
  });

  it('validates the date format', () => {
    expect(firstErrors({ purchasedOn: '01/11/2026' }).purchasedOn).toBe('Fecha no válida');
  });
});

describe('part totals', () => {
  it('multiplies quantity by unit cost without float drift', () => {
    expect(lineTotalUsd({ quantity: 3, unitCostUsd: 0.1 })).toBe(0.3); // 0.30000000000000004 in floats
    expect(lineTotalUsd({ quantity: 2.5, unitCostUsd: 7.4 })).toBe(18.5);
    expect(lineTotalCents({ quantity: 4, unitCostUsd: 28.5 })).toBe(11400);
    expect(lineTotalUsd({ quantity: 1.33, unitCostUsd: 2.99 })).toBe(3.98); // 3.9767 rounded
    expect(lineTotalUsd({ quantity: 2, unitCostUsd: null })).toBeNull();
  });

  it('sums priced parts and counts the unpriced ones', () => {
    expect(
      summarizeParts([
        { quantity: 1, unitCostUsd: 0.1 },
        { quantity: 1, unitCostUsd: 0.2 },
        { quantity: 5, unitCostUsd: null },
      ]),
    ).toEqual({ count: 3, totalUsd: 0.3, unpricedCount: 1 });
    expect(summarizeParts([])).toEqual({ count: 0, totalUsd: 0, unpricedCount: 0 });
  });
});

let seq = 0;
function part(overrides: Partial<PartWithStats>): PartWithStats {
  seq += 1;
  return {
    id: `p-${seq}`,
    vehicleId: 'veh-1',
    name: `Repuesto ${seq}`,
    partNumber: `C-${seq}`,
    purchasedFrom: 'Tienda',
    purchasedOn: '2026-06-01',
    quantity: 1,
    unitCostUsd: 10,
    notes: null,
    attachmentCount: 0,
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

describe('queryParts', () => {
  const base: PartListQuery = {
    search: '',
    from: null,
    to: null,
    sort: 'purchasedOn',
    direction: 'desc',
    page: 1,
  };
  const items = [
    part({
      name: 'Filtro de aceite',
      partNumber: 'FO-221',
      purchasedFrom: 'Repuestos Ejemplo Norte',
      purchasedOn: '2026-01-10',
      quantity: 1,
      unitCostUsd: 12.75,
    }),
    part({
      name: 'Batería 12 V',
      partNumber: 'BT-100',
      purchasedFrom: 'Baterías de Prueba',
      purchasedOn: '2026-03-05',
      quantity: 1,
      unitCostUsd: 142,
    }),
    part({
      name: 'Llanta',
      partNumber: 'LL-2157',
      purchasedFrom: 'Llantera Ficticia',
      purchasedOn: '2026-07-20',
      quantity: 2,
      unitCostUsd: 185,
    }),
    part({
      name: 'Bujías',
      partNumber: null,
      purchasedFrom: 'Autopartes Muestra',
      purchasedOn: null,
      quantity: 4,
      unitCostUsd: null,
    }),
    ...Array.from({ length: 9 }, (_, i) =>
      part({ name: `Tornillo ${i + 1}`, purchasedOn: `2026-09-${String(i + 10)}`, unitCostUsd: 1 }),
    ),
  ];
  const run = (q: Partial<PartListQuery>) => queryParts(items, { ...base, ...q });

  it('paginates 10 rows per page, newest first, undated last', () => {
    const p1 = run({});
    expect(p1).toMatchObject({ total: 13, page: 1, pageCount: 2 });
    expect(p1.rows).toHaveLength(10);
    expect(p1.rows[0]?.name).toBe('Tornillo 9');
    const p2 = run({ page: 2 });
    expect(p2.rows.map((p) => p.name)).toEqual(['Batería 12 V', 'Filtro de aceite', 'Bujías']);
    expect(run({ page: 50 }).page).toBe(2);
  });

  it('searches name, code and store ignoring case and accents', () => {
    expect(run({ search: 'bateria' }).rows.map((p) => p.name)).toEqual(['Batería 12 V']);
    expect(run({ search: 'll-2157' }).rows.map((p) => p.name)).toEqual(['Llanta']);
    expect(run({ search: 'ejemplo norte' }).rows.map((p) => p.name)).toEqual(['Filtro de aceite']);
    expect(run({ search: 'nada' }).total).toBe(0);
  });

  it('filters by an inclusive date range, excluding undated parts', () => {
    const r = run({ from: '2026-03-05', to: '2026-07-20' });
    expect(r.rows.map((p) => p.name).sort()).toEqual(['Batería 12 V', 'Llanta']);
    expect(run({ from: '2026-09-15' }).total).toBe(4); // Tornillo 6–9
    expect(run({ to: '2026-01-10' }).rows.map((p) => p.name)).toEqual(['Filtro de aceite']);
    expect(run({ from: '2026-12-01', to: '2026-01-01' }).total).toBe(0);
  });

  it('sorts by any column; empty values stay last in both directions', () => {
    const byTotal = run({ sort: 'total', direction: 'desc', pageSize: 50 }).rows;
    expect(byTotal[0]?.name).toBe('Llanta'); // 2 × 185
    expect(byTotal.at(-1)?.name).toBe('Bujías'); // no cost
    const byTotalAsc = run({ sort: 'total', direction: 'asc', pageSize: 50 }).rows;
    expect(byTotalAsc.at(-1)?.name).toBe('Bujías');
    const byCode = run({ sort: 'partNumber', direction: 'asc', pageSize: 50 }).rows;
    expect(byCode[0]?.partNumber).toBe('BT-100');
    expect(byCode.at(-1)?.partNumber).toBeNull();
    const byName = run({ sort: 'name', direction: 'asc', pageSize: 50 }).rows.map((p) => p.name);
    expect(byName.slice(0, 3)).toEqual(['Batería 12 V', 'Bujías', 'Filtro de aceite']);
    const byQty = run({ sort: 'quantity', direction: 'desc', pageSize: 50 }).rows;
    expect(byQty[0]?.name).toBe('Bujías');
  });

  it('summarizes every matching part across pages, not only the visible page', () => {
    const r = run({});
    expect(r.rows).toHaveLength(10);
    // 12.75 + 142 + 370 + 9 × 1 = 533.75; Bujías has no cost.
    expect(r.summary).toEqual({ count: 13, totalUsd: 533.75, unpricedCount: 1 });
    expect(run({ search: 'tornillo' }).summary.totalUsd).toBe(9);
  });
});

describe('parsePartListParams', () => {
  it('reads search, dates, order and page from the URL with safe defaults', () => {
    expect(
      parsePartListParams(
        new URLSearchParams('q=filtro&desde=2026-01-01&hasta=bad&orden=-total&pagina=2'),
      ),
    ).toEqual({
      search: 'filtro',
      from: '2026-01-01',
      to: null,
      sort: 'total',
      direction: 'desc',
      page: 2,
    });
    expect(parsePartListParams(new URLSearchParams('orden=nope&pagina=-3'))).toMatchObject({
      sort: 'purchasedOn',
      direction: 'desc',
      page: 1,
    });
  });
});
