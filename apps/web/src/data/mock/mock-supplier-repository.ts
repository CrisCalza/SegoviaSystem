import type {
  IsoDate,
  Salesperson,
  SalespersonAssignment,
  Supplier,
  SupplierBranch,
  SupplierPart,
} from '@/domain';
import { addDays, todayIso } from '@/lib/calendar';
import {
  NotFoundError,
  RuleError,
  type CreateSalespersonInput,
  type CreateSupplierBranchInput,
  type CreateSupplierInput,
  type SupplierPartInput,
  type SupplierRepository,
  type UpdateSalespersonInput,
  type UpdateSupplierBranchInput,
  type UpdateSupplierInput,
} from '../types';
import { clone, newId, nowIso, type MockDatabase } from './mock-database';

const byText = (a: string, b: string) => a.localeCompare(b, 'es', { numeric: true });
const trimOrNull = (value: string | null | undefined) =>
  value === undefined ? undefined : value?.trim() || null;

/**
 * Suppliers, branches, salespeople (process 8) and parts by supplier, with the database rules:
 * unique names ignoring case (duplicate), one current branch per salesperson, move_salesperson
 * errors, deactivation ends the current assignment, RESTRICT from purchase orders (in_use).
 * `now` pins "today" in tests.
 */
export class MockSupplierRepository implements SupplierRepository {
  constructor(
    private readonly db: MockDatabase,
    private readonly now: () => Date = () => new Date(),
  ) {}

  // Suppliers ----------------------------------------------------------------
  async list(): Promise<Supplier[]> {
    return clone([...this.db.read().suppliers].sort((a, b) => byText(a.name, b.name)));
  }

  async getById(id: string): Promise<Supplier | null> {
    const row = this.db.read().suppliers.find((s) => s.id === id);
    return row ? clone(row) : null;
  }

  async create(input: CreateSupplierInput): Promise<Supplier> {
    const cleaned = this.cleanSupplier(input);
    this.assertSupplierName(cleaned.name, null);
    const now = nowIso();
    const row: Supplier = { ...cleaned, id: newId('sup'), createdAt: now, updatedAt: now };
    this.db.write((t) => {
      t.suppliers.push(row);
    });
    return clone(row);
  }

  async update(id: string, input: UpdateSupplierInput): Promise<Supplier> {
    const current = this.requireSupplier(id);
    const cleaned = this.cleanSupplier(input);
    if (cleaned.name !== undefined) this.assertSupplierName(cleaned.name, id);
    const row: Supplier = { ...current, ...cleaned, id, updatedAt: nowIso() };
    this.db.write((t) => {
      t.suppliers = t.suppliers.map((s) => (s.id === id ? row : s));
    });
    return clone(row);
  }

  async remove(id: string): Promise<void> {
    this.requireSupplier(id);
    const tables = this.db.read() as ReturnType<MockDatabase['read']> & {
      purchaseOrders?: { supplierId: string }[];
    };
    if (tables.purchaseOrders?.some((o) => o.supplierId === id)) {
      throw new RuleError('in_use', 'purchase_orders');
    }
    const branchIds = new Set(
      tables.supplierBranches.filter((b) => b.supplierId === id).map((b) => b.id),
    );
    if (tables.salespersonAssignments.some((a) => branchIds.has(a.branchId))) {
      // salesperson_assignments.branch_id is RESTRICT: the cascade to branches stops there.
      throw new RuleError('in_use', 'salesperson_assignments');
    }
    this.db.write((t) => {
      t.suppliers = t.suppliers.filter((s) => s.id !== id);
      t.supplierBranches = t.supplierBranches.filter((b) => b.supplierId !== id);
      t.supplierParts = t.supplierParts.filter((p) => p.supplierId !== id);
    });
  }

  // Branches -----------------------------------------------------------------
  async listBranches(): Promise<SupplierBranch[]> {
    return clone([...this.db.read().supplierBranches].sort((a, b) => byText(a.name, b.name)));
  }

  async createBranch(input: CreateSupplierBranchInput): Promise<SupplierBranch> {
    this.requireSupplier(input.supplierId);
    const cleaned = this.cleanBranch(input);
    this.assertBranchName(input.supplierId, cleaned.name, null);
    const now = nowIso();
    const row: SupplierBranch = { ...cleaned, id: newId('branch'), createdAt: now, updatedAt: now };
    this.db.write((t) => {
      t.supplierBranches.push(row);
    });
    return clone(row);
  }

  async updateBranch(id: string, input: UpdateSupplierBranchInput): Promise<SupplierBranch> {
    const current = this.db.read().supplierBranches.find((b) => b.id === id);
    if (!current) throw new NotFoundError('SupplierBranch', id);
    const cleaned = this.cleanBranch(input);
    if (cleaned.name !== undefined) this.assertBranchName(current.supplierId, cleaned.name, id);
    const row: SupplierBranch = { ...current, ...cleaned, id, updatedAt: nowIso() };
    this.db.write((t) => {
      t.supplierBranches = t.supplierBranches.map((b) => (b.id === id ? row : b));
    });
    return clone(row);
  }

  async removeBranch(id: string): Promise<void> {
    if (!this.db.read().supplierBranches.some((b) => b.id === id)) {
      throw new NotFoundError('SupplierBranch', id);
    }
    if (this.db.read().salespersonAssignments.some((a) => a.branchId === id)) {
      throw new RuleError('in_use', 'salesperson_assignments');
    }
    this.db.write((t) => {
      t.supplierBranches = t.supplierBranches.filter((b) => b.id !== id);
    });
  }

  // Salespeople --------------------------------------------------------------
  async listSalespeople(): Promise<Salesperson[]> {
    return clone([...this.db.read().salespeople].sort((a, b) => byText(a.fullName, b.fullName)));
  }

  /** Two writes, like the database: the row, then move_salesperson (first assignment). */
  async createSalesperson(input: CreateSalespersonInput): Promise<Salesperson> {
    const now = nowIso();
    const row: Salesperson = {
      id: newId('sp'),
      fullName: input.fullName.trim(),
      phone: trimOrNull(input.phone) ?? null,
      email: trimOrNull(input.email) ?? null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    this.db.write((t) => {
      t.salespeople.push(row);
    });
    try {
      await this.moveSalesperson(row.id, input.branchId, input.assignedFrom);
    } catch (error) {
      this.db.write((t) => {
        t.salespeople = t.salespeople.filter((s) => s.id !== row.id);
      });
      throw error;
    }
    return clone(row);
  }

  async updateSalesperson(id: string, input: UpdateSalespersonInput): Promise<Salesperson> {
    const current = this.db.read().salespeople.find((s) => s.id === id);
    if (!current) throw new NotFoundError('Salesperson', id);
    const row: Salesperson = {
      ...current,
      ...input,
      ...(input.fullName !== undefined && { fullName: input.fullName.trim() }),
      ...(input.phone !== undefined && { phone: trimOrNull(input.phone) ?? null }),
      ...(input.email !== undefined && { email: trimOrNull(input.email) ?? null }),
      id,
      updatedAt: nowIso(),
    };
    const today = todayIso(this.now());
    this.db.write((t) => {
      t.salespeople = t.salespeople.map((s) => (s.id === id ? row : s));
      // salespeople_end_assignment_on_deactivate
      if (current.isActive && !row.isActive) {
        t.salespersonAssignments = t.salespersonAssignments.map((a) =>
          a.salespersonId === id && a.assignedTo === null
            ? { ...a, assignedTo: a.assignedFrom > today ? a.assignedFrom : today }
            : a,
        );
      }
    });
    return clone(row);
  }

  async listAssignments(salespersonId?: string): Promise<SalespersonAssignment[]> {
    return clone(
      this.db
        .read()
        .salespersonAssignments.filter((a) => !salespersonId || a.salespersonId === salespersonId)
        .sort((a, b) => b.assignedFrom.localeCompare(a.assignedFrom)),
    );
  }

  /** Same validations and order as move_salesperson. */
  async moveSalesperson(
    salespersonId: string,
    branchId: string,
    assignedFrom: IsoDate,
  ): Promise<SalespersonAssignment> {
    const t0 = this.db.read();
    if (!assignedFrom) throw new RuleError('invalid_date');
    const salesperson = t0.salespeople.find((s) => s.id === salespersonId);
    if (!salesperson?.isActive) throw new RuleError('invalid_salesperson');
    const branch = t0.supplierBranches.find((b) => b.id === branchId);
    const supplier = t0.suppliers.find((s) => s.id === branch?.supplierId);
    if (!branch?.isActive || !supplier?.isActive) throw new RuleError('invalid_branch');
    const history = t0.salespersonAssignments.filter((a) => a.salespersonId === salespersonId);
    const current = history.find((a) => a.assignedTo === null);
    if (current) {
      if (current.branchId === branchId) throw new RuleError('already_in_branch');
      if (assignedFrom <= current.assignedFrom) throw new RuleError('invalid_date');
    } else if (history.some((a) => a.assignedTo !== null && a.assignedTo >= assignedFrom)) {
      throw new RuleError('invalid_date');
    }
    const now = nowIso();
    const created: SalespersonAssignment = {
      id: newId('spa'),
      salespersonId,
      branchId,
      assignedFrom,
      assignedTo: null,
      createdAt: now,
      updatedAt: now,
    };
    this.db.write((t) => {
      if (current) {
        t.salespersonAssignments = t.salespersonAssignments.map((a) =>
          a.id === current.id ? { ...a, assignedTo: addDays(assignedFrom, -1), updatedAt: now } : a,
        );
      }
      t.salespersonAssignments.push(created);
    });
    return clone(created);
  }

  // Parts by supplier --------------------------------------------------------
  async listSupplierParts(
    filter: { supplierId?: string; partId?: string } = {},
  ): Promise<SupplierPart[]> {
    return clone(
      this.db
        .read()
        .supplierParts.filter(
          (p) =>
            (!filter.supplierId || p.supplierId === filter.supplierId) &&
            (!filter.partId || p.partId === filter.partId),
        ),
    );
  }

  async setSupplierPart(input: SupplierPartInput): Promise<SupplierPart> {
    this.requireSupplier(input.supplierId);
    if (!this.db.read().parts.some((p) => p.id === input.partId)) {
      throw new NotFoundError('Part', input.partId);
    }
    if ((input.listPrice ?? 0) < 0 || (input.leadTimeDays ?? 0) < 0) {
      throw new RuleError('invalid_value');
    }
    const existing = this.db
      .read()
      .supplierParts.find((p) => p.supplierId === input.supplierId && p.partId === input.partId);
    const now = nowIso();
    const row: SupplierPart = {
      ...input,
      supplierPartCode: trimOrNull(input.supplierPartCode) ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.db.write((t) => {
      t.supplierParts = [
        ...t.supplierParts.filter(
          (p) => !(p.supplierId === input.supplierId && p.partId === input.partId),
        ),
        row,
      ];
    });
    return clone(row);
  }

  async removeSupplierPart(supplierId: string, partId: string): Promise<void> {
    if (
      !this.db.read().supplierParts.some((p) => p.supplierId === supplierId && p.partId === partId)
    ) {
      throw new NotFoundError('SupplierPart', `${supplierId}/${partId}`);
    }
    this.db.write((t) => {
      t.supplierParts = t.supplierParts.filter(
        (p) => !(p.supplierId === supplierId && p.partId === partId),
      );
    });
  }

  // Helpers ------------------------------------------------------------------
  private requireSupplier(id: string): Supplier {
    const row = this.db.read().suppliers.find((s) => s.id === id);
    if (!row) throw new NotFoundError('Supplier', id);
    return row;
  }

  private assertSupplierName(name: string, excludeId: string | null): void {
    const key = name.toLowerCase();
    if (this.db.read().suppliers.some((s) => s.id !== excludeId && s.name.toLowerCase() === key)) {
      throw new RuleError('duplicate', name);
    }
  }

  private assertBranchName(supplierId: string, name: string, excludeId: string | null): void {
    const key = name.toLowerCase();
    if (
      this.db
        .read()
        .supplierBranches.some(
          (b) => b.supplierId === supplierId && b.id !== excludeId && b.name.toLowerCase() === key,
        )
    ) {
      throw new RuleError('duplicate', name);
    }
  }

  private cleanSupplier<T extends UpdateSupplierInput>(input: T): T {
    return {
      ...input,
      ...(input.name !== undefined && { name: input.name.trim() }),
      ...(input.taxId !== undefined && { taxId: trimOrNull(input.taxId) }),
      ...(input.phone !== undefined && { phone: trimOrNull(input.phone) }),
      ...(input.email !== undefined && { email: trimOrNull(input.email) }),
      ...(input.notes !== undefined && { notes: trimOrNull(input.notes) }),
    };
  }

  private cleanBranch<T extends UpdateSupplierBranchInput>(input: T): T {
    return {
      ...input,
      ...(input.name !== undefined && { name: input.name.trim() }),
      ...(input.address !== undefined && { address: trimOrNull(input.address) }),
      ...(input.phone !== undefined && { phone: trimOrNull(input.phone) }),
    };
  }
}
