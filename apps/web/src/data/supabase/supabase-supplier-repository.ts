import type {
  IsoDate,
  Salesperson,
  SalespersonAssignment,
  Supplier,
  SupplierBranch,
  SupplierPart,
} from '@/domain';
import type {
  CreateSalespersonInput,
  CreateSupplierBranchInput,
  CreateSupplierInput,
  SupplierPartInput,
  SupplierRepository,
  UpdateSalespersonInput,
  UpdateSupplierBranchInput,
  UpdateSupplierInput,
} from '../types';
import { loose, type DataClient } from './client';
import { translateError } from './error-translator';
import {
  branchColumns,
  byText,
  salespersonColumns,
  supplierColumns,
  toSalesperson,
  toSalespersonAssignment,
  toSupplier,
  toSupplierBranch,
  toSupplierPart,
} from './mappers';
import { changedRow, maybeRow, rowsOf } from './rows';

const CAP = 'suppliers.manage' as const;

/**
 * Suppliers, branches, salespeople and parts by supplier (process 8). Every write needs
 * suppliers.manage (RLS). salesperson_assignments is read-only: move_salesperson writes it;
 * deactivating a salesperson ends the current assignment (database trigger).
 */
export class SupabaseSupplierRepository implements SupplierRepository {
  constructor(private readonly getClient: () => Promise<DataClient>) {}

  private async db() {
    return loose(await this.getClient());
  }

  async list(): Promise<Supplier[]> {
    const db = await this.db();
    return rowsOf(await db.from('suppliers').select('*'))
      .map(toSupplier)
      .sort((a, b) => byText(a.name, b.name));
  }

  async getById(id: string): Promise<Supplier | null> {
    const db = await this.db();
    const row = maybeRow(await db.from('suppliers').select('*').eq('id', id).maybeSingle());
    return row ? toSupplier(row) : null;
  }

  async create(input: CreateSupplierInput): Promise<Supplier> {
    const db = await this.db();
    const result = await db.from('suppliers').insert(supplierColumns(input)).select('*');
    return toSupplier(rowsOf(result, { capability: CAP })[0]);
  }

  async update(id: string, input: UpdateSupplierInput): Promise<Supplier> {
    const client = await this.getClient();
    const result = await loose(client)
      .from('suppliers')
      .update(supplierColumns(input))
      .eq('id', id)
      .select('*');
    return toSupplier(await changedRow(client, result, this.where('suppliers', id, 'Supplier')));
  }

  async remove(id: string): Promise<void> {
    const client = await this.getClient();
    const result = await loose(client).from('suppliers').delete().eq('id', id).select('id');
    await changedRow(client, result, this.where('suppliers', id, 'Supplier'));
  }

  async listBranches(): Promise<SupplierBranch[]> {
    const db = await this.db();
    return rowsOf(await db.from('supplier_branches').select('*'))
      .map(toSupplierBranch)
      .sort((a, b) => byText(a.name, b.name));
  }

  async createBranch(input: CreateSupplierBranchInput): Promise<SupplierBranch> {
    const db = await this.db();
    const result = await db.from('supplier_branches').insert(branchColumns(input)).select('*');
    return toSupplierBranch(
      rowsOf(result, { entity: 'Supplier', id: input.supplierId, capability: CAP })[0],
    );
  }

  async updateBranch(id: string, input: UpdateSupplierBranchInput): Promise<SupplierBranch> {
    const client = await this.getClient();
    const result = await loose(client)
      .from('supplier_branches')
      .update(branchColumns(input))
      .eq('id', id)
      .select('*');
    return toSupplierBranch(
      await changedRow(client, result, this.where('supplier_branches', id, 'SupplierBranch')),
    );
  }

  async removeBranch(id: string): Promise<void> {
    const client = await this.getClient();
    const result = await loose(client).from('supplier_branches').delete().eq('id', id).select('id');
    await changedRow(client, result, this.where('supplier_branches', id, 'SupplierBranch'));
  }

  async listSalespeople(): Promise<Salesperson[]> {
    const db = await this.db();
    return rowsOf(await db.from('salespeople').select('*'))
      .map(toSalesperson)
      .sort((a, b) => byText(a.fullName, b.fullName));
  }

  /**
   * Two steps: the salesperson row, then move_salesperson for the first assignment. If the
   * assignment is refused, the new row is deleted so no salesperson is left without a branch.
   */
  async createSalesperson(input: CreateSalespersonInput): Promise<Salesperson> {
    const db = await this.db();
    const result = await db
      .from('salespeople')
      .insert(
        salespersonColumns({ fullName: input.fullName, phone: input.phone, email: input.email }),
      )
      .select('*');
    const created = toSalesperson(rowsOf(result, { capability: CAP })[0]);
    try {
      await this.moveSalesperson(created.id, input.branchId, input.assignedFrom);
    } catch (error) {
      await db.from('salespeople').delete().eq('id', created.id);
      throw error;
    }
    return created;
  }

  async updateSalesperson(id: string, input: UpdateSalespersonInput): Promise<Salesperson> {
    const client = await this.getClient();
    const result = await loose(client)
      .from('salespeople')
      .update(salespersonColumns(input))
      .eq('id', id)
      .select('*');
    return toSalesperson(
      await changedRow(client, result, this.where('salespeople', id, 'Salesperson')),
    );
  }

  async listAssignments(salespersonId?: string): Promise<SalespersonAssignment[]> {
    const db = await this.db();
    let query = db.from('salesperson_assignments').select('*');
    if (salespersonId) query = query.eq('salesperson_id', salespersonId);
    return rowsOf(await query)
      .map(toSalespersonAssignment)
      .sort((a, b) => b.assignedFrom.localeCompare(a.assignedFrom));
  }

  async moveSalesperson(
    salespersonId: string,
    branchId: string,
    assignedFrom: IsoDate,
  ): Promise<SalespersonAssignment> {
    const db = await this.db();
    const { data, error } = await db.rpc('move_salesperson', {
      p_salesperson_id: salespersonId,
      p_branch_id: branchId,
      // Calendar date (YYYY-MM-DD, El Salvador) as the screen computed it.
      p_assigned_from: assignedFrom,
    });
    if (error) {
      throw translateError(error, { entity: 'Salesperson', id: salespersonId, capability: CAP });
    }
    return toSalespersonAssignment(data);
  }

  async listSupplierParts(
    filter: { supplierId?: string; partId?: string } = {},
  ): Promise<SupplierPart[]> {
    const db = await this.db();
    let query = db.from('supplier_parts').select('*');
    if (filter.supplierId) query = query.eq('supplier_id', filter.supplierId);
    if (filter.partId) query = query.eq('part_id', filter.partId);
    return rowsOf(await query).map(toSupplierPart);
  }

  async setSupplierPart(input: SupplierPartInput): Promise<SupplierPart> {
    const db = await this.db();
    const result = await db
      .from('supplier_parts')
      .upsert(
        {
          supplier_id: input.supplierId,
          part_id: input.partId,
          supplier_part_code: input.supplierPartCode?.trim() || null,
          list_price: input.listPrice,
          list_price_on: input.listPriceOn,
          lead_time_days: input.leadTimeDays,
        },
        { onConflict: 'supplier_id,part_id' },
      )
      .select('*');
    const rows = rowsOf(result, { capability: CAP });
    if (rows.length === 0) {
      throw translateError({ code: '42501', message: 'not_authorized', details: CAP });
    }
    return toSupplierPart(rows[0]);
  }

  async removeSupplierPart(supplierId: string, partId: string): Promise<void> {
    const db = await this.db();
    const result = await db
      .from('supplier_parts')
      .delete()
      .eq('supplier_id', supplierId)
      .eq('part_id', partId)
      .select('part_id');
    if (result.error) throw translateError(result.error, { capability: CAP });
    if ((result.data ?? []).length === 0) {
      const exists = await db
        .from('supplier_parts')
        .select('part_id')
        .eq('supplier_id', supplierId)
        .eq('part_id', partId)
        .maybeSingle();
      throw translateError(
        exists.data
          ? { code: '42501', message: 'not_authorized', details: CAP }
          : { code: 'PGRST116', message: 'not found' },
        { entity: 'SupplierPart', id: `${supplierId}/${partId}` },
      );
    }
  }

  private where(table: string, id: string, entity: string) {
    return { table, id, entity, capability: CAP };
  }
}
