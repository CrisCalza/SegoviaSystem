import { z } from 'zod';
import type {
  MaintenanceTypeInput,
  PartCategoryInput,
  UnitOfMeasureInput,
  VehicleModelInput,
} from '@/data';
import type { MaintenanceType, PartCategory, UnitOfMeasure, VehicleModelWithStats } from '@/domain';
import { es } from '@/i18n/es';
import type { CatalogName } from './api';

const v = es.validation;
const f = es.catalogs.fields;

/** A text field of a catalog form. All values travel as strings until the schema converts them. */
export interface CatalogField {
  name: string;
  label: string;
  required?: boolean;
  multiline?: boolean;
  numeric?: boolean;
  hint?: string;
}

type Row = VehicleModelWithStats | PartCategory | UnitOfMeasure | MaintenanceType;

export interface CatalogConfig {
  name: CatalogName;
  /** URL value of the tab (?pestana=). */
  slug: string;
  fields: CatalogField[];
  schema: z.ZodType<Record<string, unknown>, Record<string, string>>;
  /** Form values for a row (strings). */
  toForm: (row: Row | null) => Record<string, string>;
  /** Label used in messages ("Isuzu NPR", "Filtros"). */
  label: (row: Row) => string;
}

const text = (max: number) => z.string().trim().min(1, v.required).max(max, v.maxLength(max));
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, v.maxLength(max))
    .transform((value) => (value === '' ? null : value));

const frequency = z
  .string()
  .trim()
  .transform((value, ctx) => {
    if (value === '') return null;
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1 || n > 24) {
      ctx.addIssue({ code: 'custom', message: es.catalogs.frequencyRange });
      return z.NEVER;
    }
    return n;
  });

export const CATALOGS: CatalogConfig[] = [
  {
    name: 'vehicleModels',
    slug: 'modelos',
    fields: [
      { name: 'brand', label: f.brand, required: true },
      { name: 'model', label: f.model, required: true },
    ],
    schema: z.object({ brand: text(40), model: text(40) }) satisfies z.ZodType<VehicleModelInput>,
    toForm: (row) => {
      const m = row as VehicleModelWithStats | null;
      return { brand: m?.brand ?? '', model: m?.model ?? '' };
    },
    label: (row) => {
      const m = row as VehicleModelWithStats;
      return `${m.brand} ${m.model}`;
    },
  },
  {
    name: 'partCategories',
    slug: 'categorias',
    fields: [{ name: 'name', label: f.name, required: true }],
    schema: z.object({ name: text(60) }) satisfies z.ZodType<PartCategoryInput>,
    toForm: (row) => ({ name: (row as PartCategory | null)?.name ?? '' }),
    label: (row) => (row as PartCategory).name,
  },
  {
    name: 'units',
    slug: 'unidades',
    fields: [
      { name: 'code', label: f.code, required: true },
      { name: 'name', label: f.name, required: true },
    ],
    schema: z.object({ code: text(20), name: text(40) }) satisfies z.ZodType<UnitOfMeasureInput>,
    toForm: (row) => {
      const u = row as UnitOfMeasure | null;
      return { code: u?.code ?? '', name: u?.name ?? '' };
    },
    label: (row) => (row as UnitOfMeasure).name,
  },
  {
    name: 'maintenanceTypes',
    slug: 'tipos-de-mantenimiento',
    fields: [
      { name: 'name', label: f.name, required: true },
      {
        name: 'frequencyMonths',
        label: f.frequencyMonths,
        numeric: true,
        hint: es.catalogs.frequencyHint,
      },
      { name: 'description', label: f.description, multiline: true },
    ],
    schema: z.object({
      name: text(80),
      description: optional(500),
      frequencyMonths: frequency,
    }) satisfies z.ZodType<Omit<MaintenanceTypeInput, 'isActive'>>,
    toForm: (row) => {
      const m = row as MaintenanceType | null;
      return {
        name: m?.name ?? '',
        description: m?.description ?? '',
        frequencyMonths: m?.frequencyMonths === null || !m ? '' : String(m.frequencyMonths),
      };
    },
    label: (row) => (row as MaintenanceType).name,
  },
];

export function catalogBySlug(slug: string | null): CatalogConfig {
  return CATALOGS.find((c) => c.slug === slug) ?? (CATALOGS[0] as CatalogConfig);
}
