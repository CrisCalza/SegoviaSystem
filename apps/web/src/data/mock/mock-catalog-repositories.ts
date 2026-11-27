import type {
  MaintenanceType,
  PartCategory,
  UnitOfMeasure,
  VehicleModel,
  VehicleModelWithStats,
} from '@/domain';
import {
  NotFoundError,
  RuleError,
  type CatalogRepositories,
  type CatalogRepository,
  type MaintenanceTypeInput,
  type PartCategoryInput,
  type UnitOfMeasureInput,
  type VehicleModelInput,
} from '../types';
import { clone, newId, nowIso, type MockDatabase, type MockTables } from './mock-database';

interface Row {
  id: string;
  createdAt: string;
  updatedAt: string;
}

type TableKey = 'vehicleModels' | 'partCategories' | 'units' | 'maintenanceTypes';

interface CatalogSpec<Item extends Row, Input, ListItem> {
  table: TableKey;
  entity: string;
  idPrefix: string;
  /** The unique value, as the database index compares it (lower() where it ignores case). */
  uniqueKey: (item: Input | Item) => string;
  clean: (input: Partial<Input>) => Partial<Input>;
  sort: (a: Item, b: Item) => number;
  /** Who still uses the row (RESTRICT foreign keys), or null. */
  usedBy: (id: string, tables: Readonly<MockTables>) => string | null;
  toListItem: (item: Item, tables: Readonly<MockTables>) => ListItem;
}

const trim = (value: string | undefined) => (value === undefined ? undefined : value.trim());

/**
 * Generic catalog over one mock table, with the database rules: unique key (duplicate),
 * RESTRICT on delete (in_use), trimmed text. Capabilities are checked by withPermissions.
 */
class MockCatalog<Item extends Row, Input, ListItem = Item> implements CatalogRepository<
  Item,
  Input,
  ListItem
> {
  constructor(
    private readonly db: MockDatabase,
    private readonly spec: CatalogSpec<Item, Input, ListItem>,
  ) {}

  private rows(tables: Readonly<MockTables> = this.db.read()): Item[] {
    return tables[this.spec.table] as unknown as Item[];
  }

  async list(): Promise<ListItem[]> {
    const tables = this.db.read();
    return clone(
      [...this.rows(tables)].sort(this.spec.sort).map((r) => this.spec.toListItem(r, tables)),
    );
  }

  async create(input: Input): Promise<Item> {
    const cleaned = { ...input, ...this.spec.clean(input) } as Input;
    this.assertUnique(cleaned, null);
    const now = nowIso();
    const item = {
      ...cleaned,
      id: newId(this.spec.idPrefix),
      createdAt: now,
      updatedAt: now,
    } as unknown as Item;
    this.db.write((t) => {
      (t[this.spec.table] as unknown as Item[]).push(item);
    });
    return clone(item);
  }

  async update(id: string, input: Partial<Input>): Promise<Item> {
    const current = this.require(id);
    const updated = {
      ...current,
      ...input,
      ...this.spec.clean(input),
      id,
      updatedAt: nowIso(),
    } as Item;
    this.assertUnique(updated, id);
    this.db.write((t) => {
      const table = t[this.spec.table] as unknown as Item[];
      (t as unknown as Record<TableKey, Item[]>)[this.spec.table] = table.map((r) =>
        r.id === id ? updated : r,
      );
    });
    return clone(updated);
  }

  async remove(id: string): Promise<void> {
    this.require(id);
    const usedBy = this.spec.usedBy(id, this.db.read());
    if (usedBy !== null) throw new RuleError('in_use', usedBy);
    this.db.write((t) => {
      const table = t[this.spec.table] as unknown as Item[];
      (t as unknown as Record<TableKey, Item[]>)[this.spec.table] = table.filter(
        (r) => r.id !== id,
      );
    });
  }

  private require(id: string): Item {
    const row = this.rows().find((r) => r.id === id);
    if (!row) throw new NotFoundError(this.spec.entity, id);
    return row;
  }

  private assertUnique(candidate: Input | Item, excludeId: string | null): void {
    const key = this.spec.uniqueKey(candidate);
    if (this.rows().some((r) => r.id !== excludeId && this.spec.uniqueKey(r) === key)) {
      throw new RuleError('duplicate', key);
    }
  }
}

const byText = (a: string, b: string) => a.localeCompare(b, 'es', { numeric: true });
const nothingUses = () => null;
const same = <T>(item: T) => item;

export function createMockCatalogs(db: MockDatabase): CatalogRepositories {
  return {
    vehicleModels: new MockCatalog<VehicleModel, VehicleModelInput, VehicleModelWithStats>(db, {
      table: 'vehicleModels',
      entity: 'VehicleModel',
      idPrefix: 'vmodel',
      uniqueKey: (m) => `${m.brand.toLowerCase()}|${m.model.toLowerCase()}`,
      clean: (i) => ({
        ...(i.brand !== undefined && { brand: trim(i.brand) }),
        ...(i.model !== undefined && { model: trim(i.model) }),
      }),
      sort: (a, b) => byText(`${a.brand} ${a.model}`, `${b.brand} ${b.model}`),
      usedBy: (id, t) => (t.vehicles.some((v) => v.modelId === id) ? 'vehicles' : null),
      toListItem: (m, t) => ({
        ...m,
        vehicleCount: t.vehicles.filter((v) => v.modelId === m.id).length,
        partCount: t.partCompatibility.filter((c) => c.vehicleModelId === m.id).length,
      }),
    }),
    partCategories: new MockCatalog<PartCategory, PartCategoryInput>(db, {
      table: 'partCategories',
      entity: 'PartCategory',
      idPrefix: 'pcat',
      uniqueKey: (c) => c.name.toLowerCase(),
      clean: (i) => ({ ...(i.name !== undefined && { name: trim(i.name) }) }),
      sort: (a, b) => byText(a.name, b.name),
      usedBy: (id, t) => (t.parts.some((p) => p.categoryId === id) ? 'parts' : null),
      toListItem: same,
    }),
    units: new MockCatalog<UnitOfMeasure, UnitOfMeasureInput>(db, {
      table: 'units',
      entity: 'UnitOfMeasure',
      idPrefix: 'unit',
      // units_of_measure.code is unique as written (no lower()).
      uniqueKey: (u) => u.code,
      clean: (i) => ({
        ...(i.code !== undefined && { code: trim(i.code) }),
        ...(i.name !== undefined && { name: trim(i.name) }),
      }),
      sort: (a, b) => byText(a.name, b.name),
      usedBy: (id, t) => (t.parts.some((p) => p.unitId === id) ? 'parts' : null),
      toListItem: same,
    }),
    maintenanceTypes: new MockCatalog<MaintenanceType, MaintenanceTypeInput>(db, {
      table: 'maintenanceTypes',
      entity: 'MaintenanceType',
      idPrefix: 'mtype',
      uniqueKey: (m) => m.name.toLowerCase(),
      clean: (i) => ({
        ...(i.name !== undefined && { name: trim(i.name) }),
        ...(i.description !== undefined && { description: i.description?.trim() || null }),
      }),
      sort: (a, b) => byText(a.name, b.name),
      usedBy: nothingUses, // maintenances.maintenance_type_id (phase E)
      toListItem: same,
    }),
  };
}
