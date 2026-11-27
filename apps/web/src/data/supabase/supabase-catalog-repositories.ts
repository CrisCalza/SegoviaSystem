import type {
  MaintenanceType,
  PartCategory,
  UnitOfMeasure,
  VehicleModel,
  VehicleModelWithStats,
} from '@/domain';
import type {
  CatalogRepositories,
  CatalogRepository,
  MaintenanceTypeInput,
  PartCategoryInput,
  UnitOfMeasureInput,
  VehicleModelInput,
} from '../types';
import type { DataClient } from './client';
import {
  byText,
  toMaintenanceType,
  toPartCategory,
  toUnit,
  toVehicleModel,
  toVehicleModelWithStats,
} from './mappers';
import { changedRow, rowsOf, type TableName } from './rows';

type CatalogTable = Extract<
  TableName,
  'vehicle_models' | 'part_categories' | 'units_of_measure' | 'maintenance_types'
>;

interface Spec<Item, Input, ListItem> {
  table: CatalogTable;
  entity: string;
  select: string;
  toItem: (row: unknown) => Item;
  toListItem: (row: unknown) => ListItem;
  columns: (input: Partial<Input>) => Record<string, unknown>;
  sort: (a: ListItem, b: ListItem) => number;
}

const trim = (value: string | undefined) => (value === undefined ? undefined : value.trim());
const defined = (row: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined));

/**
 * One catalog table. Reading: data.read; writing: catalogs.manage (RLS). Unique names (ignoring
 * case) raise 23505 → RuleError duplicate; a row still referenced raises 23503 → in_use.
 */
class SupabaseCatalog<Item, Input, ListItem = Item> implements CatalogRepository<
  Item,
  Input,
  ListItem
> {
  constructor(
    private readonly getClient: () => Promise<DataClient>,
    private readonly spec: Spec<Item, Input, ListItem>,
  ) {}

  async list(): Promise<ListItem[]> {
    const client = await this.getClient();
    return rowsOf(await client.from(this.spec.table).select(this.spec.select))
      .map((row) => this.spec.toListItem(row))
      .sort(this.spec.sort);
  }

  async create(input: Input): Promise<Item> {
    const client = await this.getClient();
    const result = await client
      .from(this.spec.table as 'part_categories')
      .insert(this.spec.columns(input) as { name: string })
      .select('*');
    return this.spec.toItem(rowsOf(result, { capability: 'catalogs.manage' })[0]);
  }

  async update(id: string, input: Partial<Input>): Promise<Item> {
    const client = await this.getClient();
    const result = await client
      .from(this.spec.table as 'part_categories')
      .update(this.spec.columns(input) as { name?: string })
      .eq('id', id)
      .select('*');
    return this.spec.toItem(
      await changedRow(client, result, {
        table: this.spec.table,
        id,
        entity: this.spec.entity,
        capability: 'catalogs.manage',
      }),
    );
  }

  async remove(id: string): Promise<void> {
    const client = await this.getClient();
    const result = await client.from(this.spec.table).delete().eq('id', id).select('id');
    await changedRow(client, result, {
      table: this.spec.table,
      id,
      entity: this.spec.entity,
      capability: 'catalogs.manage',
    });
  }
}

export function createSupabaseCatalogs(getClient: () => Promise<DataClient>): CatalogRepositories {
  return {
    vehicleModels: new SupabaseCatalog<VehicleModel, VehicleModelInput, VehicleModelWithStats>(
      getClient,
      {
        table: 'vehicle_models',
        entity: 'VehicleModel',
        select: '*, vehicles(count), part_compatibility(count)',
        toItem: toVehicleModel,
        toListItem: toVehicleModelWithStats,
        columns: (i) => defined({ brand: trim(i.brand), model: trim(i.model) }),
        sort: (a, b) => byText(`${a.brand} ${a.model}`, `${b.brand} ${b.model}`),
      },
    ),
    partCategories: new SupabaseCatalog<PartCategory, PartCategoryInput>(getClient, {
      table: 'part_categories',
      entity: 'PartCategory',
      select: '*',
      toItem: toPartCategory,
      toListItem: toPartCategory,
      columns: (i) => defined({ name: trim(i.name) }),
      sort: (a, b) => byText(a.name, b.name),
    }),
    units: new SupabaseCatalog<UnitOfMeasure, UnitOfMeasureInput>(getClient, {
      table: 'units_of_measure',
      entity: 'UnitOfMeasure',
      select: '*',
      toItem: toUnit,
      toListItem: toUnit,
      columns: (i) => defined({ code: trim(i.code), name: trim(i.name) }),
      sort: (a, b) => byText(a.name, b.name),
    }),
    maintenanceTypes: new SupabaseCatalog<MaintenanceType, MaintenanceTypeInput>(getClient, {
      table: 'maintenance_types',
      entity: 'MaintenanceType',
      select: '*',
      toItem: toMaintenanceType,
      toListItem: toMaintenanceType,
      columns: (i) =>
        defined({
          name: trim(i.name),
          description: i.description === undefined ? undefined : i.description?.trim() || null,
          frequency_months: i.frequencyMonths,
          is_active: i.isActive,
        }),
      sort: (a, b) => byText(a.name, b.name),
    }),
  };
}
