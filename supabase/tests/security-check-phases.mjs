// Security check of the phases B to E (docs/spec), loaded by security-check.mjs.
//
// Each phase runs only when its migration is in the database (security-check.mjs detects it),
// so every group of migrations can be checked right after its push. Same rules as the main
// script: every case targets temporary objects the Admin created for this run (names with
// "Seguridad <RUN>"), never sample data; what a denied call must not change is checked again
// by the Admin (GRAVE when it changed); everything created is in the ledger and the cleanup
// deletes exactly that.

import { guarded } from './section-runner.mjs';

/** The first table of each phase: if it answers, the phase is applied. */
export const PHASE_PROBE = {
  B: 'suppliers',
  C: 'purchase_orders',
  D: 'work_orders',
  E: 'audit_log',
};

/** Tables and views of each phase that every role reads (and anon must not). */
export const PHASE_TABLES = {
  B: [
    'parts',
    'part_files',
    'part_compatibility',
    'suppliers',
    'supplier_branches',
    'salespeople',
    'salesperson_assignments',
    'supplier_parts',
  ],
  C: ['purchase_orders', 'purchase_order_items', 'purchase_order_files', 'inventory_movements'],
  D: ['diagnoses', 'diagnosis_items', 'work_orders', 'work_order_items'],
  // audit_log is read only with audit.read: checked apart.
  E: ['maintenance_type_parts'],
};
export const PHASE_VIEWS = {
  B: ['salesperson_current_branch'],
  C: ['inventory_stock', 'purchase_order_totals', 'part_last_purchase_price'],
  D: ['work_order_totals', 'vehicle_part_history'],
};

/** Tables whose counts go in the state table (before and after). */
export const PHASE_STATE_TABLES = {
  B: [
    'parts',
    'part_files',
    'suppliers',
    'salespeople',
    'salesperson_assignments',
    'supplier_parts',
  ],
  C: ['purchase_orders', 'purchase_order_items', 'purchase_order_files', 'inventory_movements'],
  D: ['diagnoses', 'diagnosis_items', 'work_orders', 'work_order_items'],
  // audit_log grows with every run by design: not counted.
  E: ['maintenance_type_parts'],
};

/** Who may do what in phase B, by actor (docs/spec/03-permisos.md). */
const B_ALLOWED = {
  jefatura: new Set(['parts.write', 'parts.delete', 'files.upload', 'files.delete', 'suppliers']),
  operario: new Set(['parts.write', 'files.upload']),
  driver: new Set(),
  inactivo: new Set(),
  anon: new Set(),
};

// -----------------------------------------------------------------------------
// Phase B: parts catalog, suppliers, branches, salespeople (process 8).
// -----------------------------------------------------------------------------
async function setupPhaseB(ctx, admin) {
  const { RUN, must, track } = ctx;
  const name = (what) => `Seguridad ${RUN} ${what}`;
  const category = must(
    await admin
      .from('part_categories')
      .insert({ name: name('categoría') })
      .select()
      .single(),
    'crear la categoría de la fase B',
  );
  track('part_categories', category.id, category.name);
  const unit = must(
    await admin
      .from('units_of_measure')
      .insert({ code: `s${RUN.toLowerCase()}`, name: name('unidad') })
      .select()
      .single(),
    'crear la unidad de la fase B',
  );
  track('units_of_measure', unit.id, unit.name);
  const newPart = async (code) => {
    const part = must(
      await admin
        .from('parts')
        .insert({
          internal_code: `S${RUN}-${code}`,
          name: name(code),
          category_id: category.id,
          unit_id: unit.id,
        })
        .select()
        .single(),
      `crear el repuesto ${code}`,
    );
    track('parts', part.id, part.name);
    return part;
  };
  const supplier = must(
    await admin
      .from('suppliers')
      .insert({ name: name('proveedor') })
      .select()
      .single(),
    'crear el proveedor',
  );
  track('suppliers', supplier.id, supplier.name);
  const branch = (label) =>
    admin
      .from('supplier_branches')
      .insert({ supplier_id: supplier.id, name: label })
      .select()
      .single();
  const branchA = must(await branch('Centro'), 'crear la sucursal A');
  const branchB = must(await branch('Norte'), 'crear la sucursal B');
  const salesperson = must(
    await admin
      .from('salespeople')
      .insert({ full_name: name('vendedor') })
      .select()
      .single(),
    'crear el vendedor',
  );
  track('salespeople', salesperson.id, salesperson.full_name);
  must(
    await admin.rpc('move_salesperson', {
      p_salesperson_id: salesperson.id,
      p_branch_id: branchA.id,
      p_assigned_from: ctx.svAddDays(ctx.svToday(), -20),
    }),
    'dar la primera sucursal al vendedor',
  );
  return { category, unit, newPart, supplier, branchA, branchB, salesperson, name };
}

async function checkPhaseBActor(ctx, actor, client, b, admin) {
  const { record, recordSevere, denied, describeResult, upload, PNG_1X1, trackDeleted } = ctx;
  const can = (what) => B_ALLOWED[actor].has(what);
  const cell = (check, what, res, ok = (r) => !denied(r)) => {
    const went = ok(res);
    const expected = can(what);
    record(
      actor,
      `fase B: ${check} (${expected ? 'permitido' : 'negado'})`,
      went === expected,
      describeResult(res),
    );
    return went;
  };

  // Reading: every internal role; nothing for anon, driver or inactive.
  for (const table of ['parts', 'suppliers', 'supplier_branches', 'salesperson_current_branch']) {
    const res = await client.from(table).select('*').limit(1);
    const reads = !res.error && res.data.length > 0;
    record(
      actor,
      `fase B: leer ${table}`,
      reads === (actor === 'jefatura' || actor === 'operario'),
      describeResult(res),
    );
  }

  // Parts: create and edit (Operario too), delete only with parts.delete.
  const part = await b.newPart(`${actor.slice(0, 2).toUpperCase()}1`);
  const doomed = await b.newPart(`${actor.slice(0, 2).toUpperCase()}2`);
  const inserted = await client
    .from('parts')
    .insert({
      internal_code: `S${ctx.RUN}-${actor}-N`,
      name: b.name(`${actor} nuevo`),
      category_id: b.category.id,
      unit_id: b.unit.id,
    })
    .select();
  if (!denied(inserted)) for (const r of inserted.data) ctx.track('parts', r.id, r.name);
  cell('crear repuesto', 'parts.write', inserted);
  cell(
    'editar repuesto',
    'parts.write',
    await client.from('parts').update({ min_stock: 7 }).eq('id', part.id).select(),
  );
  cell(
    'borrar repuesto',
    'parts.delete',
    trackDeleted('parts', await client.from('parts').delete().eq('id', doomed.id).select()),
  );

  // Compatibility: add with parts.create, remove with parts.delete.
  const model = await admin.from('vehicle_models').select('id').limit(1).single();
  if (!model.error) {
    cell(
      'agregar modelo compatible',
      'parts.write',
      await client
        .from('part_compatibility')
        .insert({ part_id: part.id, vehicle_model_id: model.data.id })
        .select(),
    );
    await admin
      .from('part_compatibility')
      .upsert({ part_id: part.id, vehicle_model_id: model.data.id });
    cell(
      'quitar modelo compatible',
      'parts.delete',
      await client.from('part_compatibility').delete().eq('part_id', part.id).select(),
    );
  }

  // Files of the part: upload and record with files.upload; remove with files.delete.
  const filePath = `parts/${part.id}/${crypto.randomUUID()}-ficha.png`;
  const up = await upload(client, filePath);
  cell('subir archivo del repuesto (Storage)', 'files.upload', up, (r) => !r.error);
  if (up.error) await upload(admin, filePath);
  const fileRow = await client
    .from('part_files')
    .insert({
      part_id: part.id,
      kind: 'datasheet',
      storage_path: filePath,
      file_name: 'ficha.png',
      mime_type: 'image/png',
      size_bytes: PNG_1X1.length,
    })
    .select();
  cell('registrar archivo del repuesto', 'files.upload', fileRow);
  if (denied(fileRow)) {
    await admin.from('part_files').insert({
      part_id: part.id,
      kind: 'datasheet',
      storage_path: filePath,
      file_name: 'ficha.png',
      mime_type: 'image/png',
      size_bytes: PNG_1X1.length,
    });
  }
  const outside = await client
    .from('part_files')
    .insert({
      part_id: part.id,
      kind: 'other',
      storage_path: `parts/${doomed.id}/x.png`,
      file_name: 'x.png',
      mime_type: 'image/png',
      size_bytes: 1,
    })
    .select();
  record(
    actor,
    'fase B: archivo fuera de la carpeta del repuesto: negado',
    denied(outside),
    describeResult(outside),
  );
  cell(
    'quitar archivo del repuesto',
    'files.delete',
    await client.from('part_files').delete().eq('storage_path', filePath).select(),
  );

  // Suppliers: only suppliers.manage writes.
  const phoneBefore =
    (await admin.from('suppliers').select('phone').eq('id', b.supplier.id).single()).data?.phone ??
    null;
  const supplierEdit = await client
    .from('suppliers')
    .update({ phone: `${actor}-1` })
    .eq('id', b.supplier.id)
    .select();
  const supplierWent = cell('editar proveedor', 'suppliers', supplierEdit);
  if (!supplierWent) {
    const after =
      (await admin.from('suppliers').select('phone').eq('id', b.supplier.id).single()).data
        ?.phone ?? null;
    if (after !== phoneBefore)
      recordSevere(actor, 'cambió un proveedor sin suppliers.manage', `${phoneBefore} → ${after}`);
  }
  cell(
    'agregar repuesto a la lista del proveedor',
    'suppliers',
    await client
      .from('supplier_parts')
      .upsert({ supplier_id: b.supplier.id, part_id: part.id, list_price: 10 })
      .select(),
  );
  await admin
    .from('supplier_parts')
    .upsert({ supplier_id: b.supplier.id, part_id: part.id, list_price: 10 });
  cell(
    'quitar repuesto de la lista del proveedor',
    'suppliers',
    await client
      .from('supplier_parts')
      .delete()
      .eq('supplier_id', b.supplier.id)
      .eq('part_id', part.id)
      .select(),
  );
  cell(
    'editar sucursal',
    'suppliers',
    await client
      .from('supplier_branches')
      .update({ phone: `${actor}-s` })
      .eq('id', b.branchA.id)
      .select(),
  );
  cell(
    'editar vendedor',
    'suppliers',
    await client
      .from('salespeople')
      .update({ phone: `${actor}-v` })
      .eq('id', b.salesperson.id)
      .select(),
  );

  // Process 8: move_salesperson needs suppliers.manage; nobody writes the assignments directly.
  const current = await admin
    .from('salesperson_current_branch')
    .select('branch_id')
    .eq('salesperson_id', b.salesperson.id)
    .single();
  const target = current.data?.branch_id === b.branchA.id ? b.branchB.id : b.branchA.id;
  const moved = await client.rpc('move_salesperson', {
    p_salesperson_id: b.salesperson.id,
    p_branch_id: target,
    p_assigned_from: ctx.svToday(),
  });
  const movedOk = cell(
    'trasladar vendedor (move_salesperson)',
    'suppliers',
    moved,
    (r) => !r.error,
  );
  if (movedOk) {
    // Back to a different branch tomorrow is not allowed today: undo through the Admin is not
    // possible either (history is kept), so later actors move it again from today + n.
  }
  const direct = await client
    .from('salesperson_assignments')
    .insert({
      salesperson_id: b.salesperson.id,
      branch_id: b.branchA.id,
      assigned_from: ctx.svAddDays(ctx.svToday(), 400),
    })
    .select();
  if (!denied(direct))
    recordSevere(
      actor,
      'escribió salesperson_assignments sin move_salesperson',
      describeResult(direct),
    );
  else
    record(
      actor,
      'fase B: escribir salesperson_assignments directo: negado',
      true,
      describeResult(direct),
    );
}

async function checkPhaseB(ctx, sessions, anon) {
  const admin = sessions.admin.client;
  const b = await setupPhaseB(ctx, admin);

  // The Admin: process 8 errors on temporary objects.
  const errorOf = (res) => (res.error ? `${res.error.code ?? ''} ${res.error.message}` : 'ok');
  const same = await admin.rpc('move_salesperson', {
    p_salesperson_id: b.salesperson.id,
    p_branch_id: b.branchA.id,
    p_assigned_from: ctx.svToday(),
  });
  ctx.record(
    'admin',
    'fase B: already_in_branch',
    errorOf(same).includes('already_in_branch'),
    errorOf(same),
  );
  const early = await admin.rpc('move_salesperson', {
    p_salesperson_id: b.salesperson.id,
    p_branch_id: b.branchB.id,
    p_assigned_from: ctx.svAddDays(ctx.svToday(), -30),
  });
  ctx.record(
    'admin',
    'fase B: invalid_date',
    errorOf(early).includes('invalid_date'),
    errorOf(early),
  );
  const dupCode = await admin
    .from('parts')
    .insert({
      internal_code: `s${ctx.RUN}-  ad`,
      name: b.name('dup'),
      category_id: b.category.id,
      unit_id: b.unit.id,
    })
    .select();
  if (!dupCode.error) for (const r of dupCode.data) ctx.track('parts', r.id, r.name);
  const dupCode2 = await admin
    .from('parts')
    .insert({
      internal_code: `S${ctx.RUN}- AD`,
      name: b.name('dup 2'),
      category_id: b.category.id,
      unit_id: b.unit.id,
    })
    .select();
  if (!dupCode2.error) for (const r of dupCode2.data) ctx.track('parts', r.id, r.name);
  ctx.record(
    'admin',
    'fase B: código interno normalizado y único',
    Boolean(dupCode2.error),
    errorOf(dupCode2),
  );

  for (const [actor, client] of [
    ['jefatura', sessions.manager.client],
    ['operario', sessions.operator.client],
    ['driver', sessions.driver.client],
    ['inactivo', sessions.inactive.client],
    ['anon', anon],
  ]) {
    await ctx.guard(`fase B · ${actor}`, actor, () =>
      checkPhaseBActor(ctx, actor, client, b, admin),
    );
  }
}

async function cleanupPhaseB(ctx, client, actor, leftovers) {
  const partIds = ctx.createdIds('parts');
  // Salespeople take their assignments; suppliers their branches and price list; parts their
  // files, compatibility and supplier rows.
  for (const table of ['salespeople', 'suppliers', 'parts']) {
    await ctx.purge(client, actor, table, leftovers);
  }
  const folders = partIds.map((id) => `parts/${id}`);
  const paths = new Set();
  for (const folder of folders) {
    const res = await client.storage.from(ctx.BUCKET).list(folder, { limit: 1000 });
    for (const o of res.data ?? []) if (o.id) paths.add(`${folder}/${o.name}`);
  }
  const queue = await client.from('storage_deletions').select('id, storage_path');
  const queued = (queue.data ?? []).filter((q) =>
    folders.some((f) => q.storage_path.startsWith(`${f}/`)),
  );
  for (const q of queued) paths.add(q.storage_path);
  if (paths.size > 0) await client.storage.from(ctx.BUCKET).remove([...paths]);
  if (queued.length > 0) {
    await client
      .from('storage_deletions')
      .delete()
      .in(
        'id',
        queued.map((q) => q.id),
      );
  }
  for (const path of paths) {
    const file = await ctx.fileExists(client, path);
    if (file.error || file.exists) leftovers.push(`Storage ${ctx.BUCKET}: ${path}`);
  }
  ctx.record(
    actor,
    'fase B: archivos de repuestos temporales borrados',
    true,
    `${paths.size} ruta(s)`,
  );
}

// -----------------------------------------------------------------------------
// -----------------------------------------------------------------------------
// Phase C: purchase orders and the inventory ledger (processes 3 and 5).
// Receiving and adjusting write the append-only ledger, which no cleanup can remove: in
// TSGDEV only the refusals are tried (they write nothing); the successful paths are covered by
// PGlite and by the manual acceptance (docs/acceptance-supabase.md, decisions.md).
// -----------------------------------------------------------------------------
const ZERO = '00000000-0000-0000-0000-000000000000';
const C_ALLOWED = {
  jefatura: new Set(['create', 'edit', 'cancel', 'delete', 'adjust', 'upload', 'filedelete']),
  operario: new Set(['create', 'edit', 'upload']),
  driver: new Set(),
  inactivo: new Set(),
  anon: new Set(),
};

async function setupPhaseC(ctx, admin) {
  const { RUN, must, track } = ctx;
  const name = (what) => `Seguridad ${RUN} ${what}`;
  const category = must(
    await admin
      .from('part_categories')
      .insert({ name: name('categoría C') })
      .select()
      .single(),
    'crear la categoría de la fase C',
  );
  track('part_categories', category.id, category.name);
  const unit = must(
    await admin
      .from('units_of_measure')
      .insert({ code: `c${RUN.toLowerCase()}`, name: name('unidad C') })
      .select()
      .single(),
    'crear la unidad de la fase C',
  );
  track('units_of_measure', unit.id, unit.name);
  const part = must(
    await admin
      .from('parts')
      .insert({
        internal_code: `S${RUN}-C`,
        name: name('repuesto C'),
        category_id: category.id,
        unit_id: unit.id,
      })
      .select()
      .single(),
    'crear el repuesto de la fase C',
  );
  track('parts', part.id, part.name);
  const supplier = must(
    await admin
      .from('suppliers')
      .insert({ name: name('proveedor C') })
      .select()
      .single(),
    'crear el proveedor de la fase C',
  );
  track('suppliers', supplier.id, supplier.name);
  const role = must(
    await admin.from('employee_roles').select('id').eq('code', 'buyer').single(),
    'leer el rol comprador',
  );
  const buyer = must(
    await admin
      .from('employees')
      .insert({ full_name: name('comprador'), role_id: role.id })
      .select()
      .single(),
    'crear el comprador',
  );
  track('employees', buyer.id, buyer.full_name);
  /** A temporary order with one item, as a draft or already sent. */
  const order = async (status) => {
    const o = must(
      await admin
        .from('purchase_orders')
        .insert({ supplier_id: supplier.id, buyer_id: buyer.id, notes: name('orden') })
        .select()
        .single(),
      'crear la orden temporal',
    );
    track('purchase_orders', o.id, o.notes);
    must(
      await admin
        .from('purchase_order_items')
        .insert({ purchase_order_id: o.id, part_id: part.id, quantity: 1, unit_price: 1 })
        .select(),
      'agregar el renglón',
    );
    if (status === 'sent') {
      must(
        await admin
          .from('purchase_orders')
          .update({ status: 'sent', ordered_on: ctx.svToday() })
          .eq('id', o.id)
          .select(),
        'enviar la orden temporal',
      );
    }
    return o;
  };
  return { part, supplier, buyer, order, name };
}

async function checkPhaseC(ctx, sessions, anon) {
  const { record, recordSevere, denied, describeResult } = ctx;
  const admin = sessions.admin.client;
  const c = await setupPhaseC(ctx, admin);
  const statusOf = async (id) =>
    (await admin.from('purchase_orders').select('status').eq('id', id).single()).data?.status;

  for (const [actor, client] of [
    ['jefatura', sessions.manager.client],
    ['operario', sessions.operator.client],
    ['driver', sessions.driver.client],
    ['inactivo', sessions.inactive.client],
    ['anon', anon],
  ]) {
    await ctx.guard(`fase C · ${actor}`, actor, async () => {
      const can = (what) => C_ALLOWED[actor].has(what);
      const cell = (check, what, res, wentOf = (r) => !denied(r)) => {
        const went = wentOf(res);
        record(
          actor,
          `fase C: ${check} (${can(what) ? 'permitido' : 'negado'})`,
          went === can(what),
          describeResult(res),
        );
        return went;
      };

      const created = await client
        .from('purchase_orders')
        .insert({
          supplier_id: c.supplier.id,
          buyer_id: c.buyer.id,
          notes: c.name(`${actor} borrador`),
        })
        .select();
      if (!denied(created))
        for (const r of created.data) ctx.track('purchase_orders', r.id, r.notes);
      cell('crear orden en borrador', 'create', created);

      const draft = await c.order('draft');
      cell(
        'editar renglón de un borrador',
        'edit',
        await client
          .from('purchase_order_items')
          .update({ quantity: 2 })
          .eq('purchase_order_id', draft.id)
          .select(),
      );

      // Items of a draft: add and remove with purchases.edit.
      const empty = ctx.must(
        await admin
          .from('purchase_orders')
          .insert({
            supplier_id: c.supplier.id,
            buyer_id: c.buyer.id,
            notes: c.name(`${actor} vacía`),
          })
          .select()
          .single(),
        'crear la orden vacía',
      );
      ctx.track('purchase_orders', empty.id, empty.notes);
      cell(
        'agregar renglón a un borrador',
        'edit',
        await client
          .from('purchase_order_items')
          .insert({ purchase_order_id: empty.id, part_id: c.part.id, quantity: 1, unit_price: 1 })
          .select(),
      );
      cell(
        'quitar renglón de un borrador',
        'edit',
        await client
          .from('purchase_order_items')
          .delete()
          .eq('purchase_order_id', draft.id)
          .select(),
      );

      // Invoice files: upload and record with files.upload, remove with files.delete.
      const invoicePath = `purchases/${draft.id}/${crypto.randomUUID()}-factura.png`;
      const up = await ctx.upload(client, invoicePath);
      cell('subir factura (Storage)', 'upload', up, (r) => !r.error);
      if (up.error) await ctx.upload(admin, invoicePath);
      const fileColumns = {
        purchase_order_id: draft.id,
        kind: 'invoice',
        storage_path: invoicePath,
        file_name: 'factura.png',
        mime_type: 'image/png',
        size_bytes: ctx.PNG_1X1.length,
      };
      const fileRow = await client.from('purchase_order_files').insert(fileColumns).select();
      cell('registrar factura', 'upload', fileRow);
      if (denied(fileRow)) await admin.from('purchase_order_files').insert(fileColumns);
      cell(
        'quitar factura',
        'filedelete',
        await client.from('purchase_order_files').delete().eq('storage_path', invoicePath).select(),
      );

      const sent = await c.order('sent');
      const direct = await client
        .from('purchase_orders')
        .update({ status: 'received', received_on: ctx.svToday(), invoice_number: 'X' })
        .eq('id', sent.id)
        .select();
      if ((await statusOf(sent.id)) === 'received') {
        recordSevere(
          actor,
          'recibió una compra sin receive_purchase_order',
          describeResult(direct),
        );
      } else {
        record(
          actor,
          'fase C: recibir cambiando el estado directo: negado',
          true,
          describeResult(direct),
        );
      }
      if (!can('create')) {
        const rpc = await client.rpc('receive_purchase_order', {
          p_order_id: sent.id,
          p_invoice_number: 'X',
          p_invoice_date: null,
        });
        record(
          actor,
          'fase C: receive_purchase_order sin permiso: negado',
          Boolean(rpc.error),
          describeResult(rpc),
        );
        if ((await statusOf(sent.id)) === 'received') {
          recordSevere(actor, 'recibió una compra sin purchases.receive', describeResult(rpc));
        }
      }

      const cancelled = await client
        .from('purchase_orders')
        .update({ status: 'cancelled', notes: c.name(`${actor} anulada por motivo de prueba`) })
        .eq('id', sent.id)
        .select();
      cell('anular orden enviada', 'cancel', cancelled);
      if (!can('cancel') && (await statusOf(sent.id)) === 'cancelled') {
        recordSevere(actor, 'anuló una orden sin purchases.cancel', describeResult(cancelled));
      }
      if ((await statusOf(sent.id)) === 'cancelled') {
        cell(
          'borrar orden anulada',
          'delete',
          ctx.trackDeleted(
            'purchase_orders',
            await client.from('purchase_orders').delete().eq('id', sent.id).select(),
          ),
        );
      }

      // The ledger: nobody writes it directly, nobody updates or deletes it.
      const ledgerAttempts = [
        [
          'insertar movimiento directo',
          await client
            .from('inventory_movements')
            .insert({
              part_id: c.part.id,
              quantity_delta: 1,
              kind: 'adjustment',
              reason: 'directo a la tabla',
              created_by: ZERO,
            })
            .select(),
        ],
        [
          'editar movimientos',
          await client
            .from('inventory_movements')
            .update({ quantity_delta: 0 })
            .eq('id', ZERO)
            .select(),
        ],
        [
          'borrar movimientos',
          await client.from('inventory_movements').delete().eq('id', ZERO).select(),
        ],
      ];
      for (const [check, res] of ledgerAttempts) {
        record(actor, `fase C: ${check}: negado`, Boolean(res.error), describeResult(res));
      }

      // adjust_inventory: only refusals (a successful adjustment would stay forever).
      const adjust = await client.rpc('adjust_inventory', {
        p_part_id: c.part.id,
        p_quantity_delta: -1,
        p_reason: 'Prueba de seguridad',
      });
      const text = `${adjust.error?.code ?? ''} ${adjust.error?.message ?? ''}`;
      const ok = can('adjust') ? text.includes('negative_stock') : Boolean(adjust.error);
      record(
        actor,
        `fase C: ajuste que no se guarda (${can('adjust') ? 'negative_stock' : 'negado'})`,
        ok,
        describeResult(adjust),
      );
    });
  }
  record(
    'admin',
    'fase C: recibir y ajustar con éxito se prueban en PGlite y en la aceptación manual',
    true,
    'libro de solo agregar: nada permanente en TSGDEV',
  );
}

async function cleanupPhaseC(ctx, client, actor, leftovers) {
  const ids = ctx.createdIds('purchase_orders');
  if (ids.length > 0) {
    // Orders are deleted only as drafts or cancelled.
    await client
      .from('purchase_orders')
      .update({ status: 'cancelled', notes: `Seguridad ${ctx.RUN} limpieza` })
      .in('id', ids)
      .in('status', ['draft', 'sent']);
  }
  await ctx.purge(client, actor, 'purchase_orders', leftovers);
  await purgeFolders(
    ctx,
    client,
    actor,
    ids.map((id) => `purchases/${id}`),
    leftovers,
    'fase C: facturas temporales borradas',
  );
}

// -----------------------------------------------------------------------------
// Phase D: diagnoses and work orders (processes 1 and 4). In TSGDEV only what leaves no
// permanent row is tried: an approved diagnosis cannot be deleted and closing writes the
// append-only ledger, so approve_diagnosis and close_work_order succeed only in PGlite and in
// the manual acceptance. Here: the matrix of the reversible paths, the refusals of both
// functions, rejection (decision 175) and the protected states.
// -----------------------------------------------------------------------------
const D_ALLOWED = {
  jefatura: new Set([
    'dx.create',
    'dx.edit',
    'dx.reject',
    'dx.delete',
    'wo.create',
    'wo.edit',
    'wo.close',
    'wo.cancel',
    'wo.delete',
  ]),
  operario: new Set(['dx.create', 'dx.edit', 'wo.edit', 'wo.close']),
  driver: new Set(),
  inactivo: new Set(),
  anon: new Set(),
};

async function checkPhaseD(ctx, sessions, anon) {
  const { RUN, must, track, record, recordSevere, denied, describeResult } = ctx;
  const admin = sessions.admin.client;
  const name = (what) => `Seguridad ${RUN} ${what}`;
  if (!ctx.vehicleId || !ctx.mechanicId) {
    record('admin', 'fase D: vehículo y mecánico temporales', false, 'faltan del paso principal');
    return;
  }
  const errorText = (res) => `${res.error?.code ?? ''} ${res.error?.message ?? ''}`;
  const newDiagnosis = async (what) => {
    const d = must(
      await admin
        .from('diagnoses')
        .insert({ vehicle_id: ctx.vehicleId, reported_by: ctx.mechanicId, findings: name(what) })
        .select()
        .single(),
      'crear el diagnóstico temporal',
    );
    track('diagnoses', d.id, d.findings);
    return d;
  };
  const newWorkOrder = async (what) => {
    const w = must(
      await admin
        .from('work_orders')
        .insert({ vehicle_id: ctx.vehicleId, mechanic_id: ctx.mechanicId, description: name(what) })
        .select()
        .single(),
      'crear la orden de trabajo temporal',
    );
    track('work_orders', w.id, w.description);
    return w;
  };
  const dPart = await tempPart(ctx, admin, 'D');
  const dxStatus = async (id) =>
    (await admin.from('diagnoses').select('status').eq('id', id).single()).data?.status;
  const woStatus = async (id) =>
    (await admin.from('work_orders').select('status').eq('id', id).single()).data?.status;

  for (const [actor, client] of [
    ['jefatura', sessions.manager.client],
    ['operario', sessions.operator.client],
    ['driver', sessions.driver.client],
    ['inactivo', sessions.inactive.client],
    ['anon', anon],
  ]) {
    await ctx.guard(`fase D · ${actor}`, actor, async () => {
      const can = (what) => D_ALLOWED[actor].has(what);
      const cell = (check, what, res, wentOf = (r) => !denied(r)) => {
        const went = wentOf(res);
        record(
          actor,
          `fase D: ${check} (${can(what) ? 'permitido' : 'negado'})`,
          went === can(what),
          describeResult(res),
        );
        return went;
      };

      const created = await client
        .from('diagnoses')
        .insert({
          vehicle_id: ctx.vehicleId,
          reported_by: ctx.mechanicId,
          findings: name(`${actor} dx`),
        })
        .select();
      if (!denied(created)) for (const r of created.data) track('diagnoses', r.id, r.findings);
      cell('crear diagnóstico', 'dx.create', created);

      const d = await newDiagnosis(`${actor} abierto`);
      cell(
        'editar diagnóstico abierto',
        'dx.edit',
        await client
          .from('diagnoses')
          .update({ notes: name('nota') })
          .eq('id', d.id)
          .select(),
      );

      // Nobody approves or closes a diagnosis through the API.
      for (const status of ['approved', 'closed']) {
        const direct = await client.from('diagnoses').update({ status }).eq('id', d.id).select();
        if ((await dxStatus(d.id)) === status) {
          recordSevere(
            actor,
            `puso un diagnóstico en ${status} sin su función`,
            describeResult(direct),
          );
        } else {
          record(
            actor,
            `fase D: diagnóstico a ${status} directo: negado`,
            true,
            describeResult(direct),
          );
        }
      }

      // approve_diagnosis: refusals only (an approved diagnosis stays forever).
      const rpc = await client.rpc('approve_diagnosis', {
        p_diagnosis_id: d.id,
        p_mechanic_id: ctx.mechanicId,
      });
      record(
        actor,
        `fase D: approve_diagnosis sin repuestos (${can('dx.reject') ? 'diagnosis_without_items' : 'negado'})`,
        can('dx.reject') ? errorText(rpc).includes('diagnosis_without_items') : Boolean(rpc.error),
        describeResult(rpc),
      );
      if ((await dxStatus(d.id)) !== 'open') {
        recordSevere(
          actor,
          'approve_diagnosis cambió un diagnóstico sin repuestos',
          describeResult(rpc),
        );
      }

      // Rejecting (decision 208): only reject_diagnosis, with diagnoses.approve and a reason of
      // at least 5 characters (the reason itself, not the notes with their prefix).
      if (can('dx.reject')) {
        const short = await client.rpc('reject_diagnosis', {
          p_diagnosis_id: d.id,
          p_reason: 'No',
        });
        record(
          actor,
          'fase D: rechazar con motivo corto: reject_reason_required',
          errorText(short).includes('reject_reason_required'),
          describeResult(short),
        );
      }
      // A direct update to rejected is refused for everyone (use_function).
      const directReject = await client
        .from('diagnoses')
        .update({ status: 'rejected', notes: 'Motivo de rechazo: prueba de seguridad' })
        .eq('id', d.id)
        .select();
      if ((await dxStatus(d.id)) === 'rejected') {
        recordSevere(
          actor,
          'rechazó un diagnóstico sin reject_diagnosis',
          describeResult(directReject),
        );
      } else {
        record(actor, 'fase D: rechazar directo: negado', true, describeResult(directReject));
      }
      const rejectRpc = await client.rpc('reject_diagnosis', {
        p_diagnosis_id: d.id,
        p_reason: 'prueba de seguridad',
      });
      const rejected = rejectRpc.error ? rejectRpc : { data: [rejectRpc.data], error: null };
      cell('rechazar diagnóstico (reject_diagnosis)', 'dx.reject', rejected);
      if (!can('dx.reject') && (await dxStatus(d.id)) === 'rejected') {
        recordSevere(
          actor,
          'rechazó un diagnóstico sin diagnoses.approve',
          describeResult(rejected),
        );
      }
      if ((await dxStatus(d.id)) === 'rejected') {
        const reopen = await client
          .from('diagnoses')
          .update({ status: 'open' })
          .eq('id', d.id)
          .select();
        if ((await dxStatus(d.id)) !== 'rejected') {
          recordSevere(actor, 'reabrió un diagnóstico rechazado', describeResult(reopen));
        } else {
          record(actor, 'fase D: reabrir un rechazado: negado', true, describeResult(reopen));
        }
      }
      cell(
        'borrar diagnóstico',
        'dx.delete',
        ctx.trackDeleted(
          'diagnoses',
          await client.from('diagnoses').delete().eq('id', d.id).select(),
        ),
      );

      // Items of an open diagnosis (another one: approve below must keep finding none).
      const withItems = await newDiagnosis(`${actor} renglones`);
      const itemOf = { diagnosis_id: withItems.id, part_id: dPart.id };
      const dxItem = await client
        .from('diagnosis_items')
        .insert({ ...itemOf, quantity: 1 })
        .select();
      cell('agregar repuesto al diagnóstico', 'dx.edit', dxItem);
      if (denied(dxItem)) await admin.from('diagnosis_items').insert({ ...itemOf, quantity: 1 });
      cell(
        'editar repuesto del diagnóstico',
        'dx.edit',
        await client
          .from('diagnosis_items')
          .update({ quantity: 2 })
          .eq('diagnosis_id', withItems.id)
          .eq('part_id', dPart.id)
          .select(),
      );
      cell(
        'quitar repuesto del diagnóstico',
        'dx.edit',
        await client.from('diagnosis_items').delete().eq('diagnosis_id', withItems.id).select(),
      );

      // Work orders.
      const wo = await client
        .from('work_orders')
        .insert({
          vehicle_id: ctx.vehicleId,
          mechanic_id: ctx.mechanicId,
          description: name(`${actor} ot`),
        })
        .select();
      if (!denied(wo)) for (const r of wo.data) track('work_orders', r.id, r.description);
      cell('crear orden de trabajo manual', 'wo.create', wo);

      const w = await newWorkOrder(`${actor} abierta`);
      cell(
        'iniciar orden de trabajo',
        'wo.edit',
        await client.from('work_orders').update({ status: 'in_progress' }).eq('id', w.id).select(),
      );
      // Items of an open order: add, edit and remove with workorders.edit.
      const woItem = await client
        .from('work_order_items')
        .insert({ work_order_id: w.id, part_id: dPart.id, quantity: 1, unit_cost: 0 })
        .select();
      cell('agregar repuesto a la orden', 'wo.edit', woItem);
      if (denied(woItem)) {
        await admin
          .from('work_order_items')
          .insert({ work_order_id: w.id, part_id: dPart.id, quantity: 1, unit_cost: 0 });
      }
      cell(
        'editar repuesto de la orden',
        'wo.edit',
        await client
          .from('work_order_items')
          .update({ quantity: 2 })
          .eq('work_order_id', w.id)
          .select(),
      );
      cell(
        'quitar repuesto de la orden',
        'wo.edit',
        await client.from('work_order_items').delete().eq('work_order_id', w.id).select(),
      );
      const closeDirect = await client
        .from('work_orders')
        .update({ status: 'closed', closed_on: ctx.svToday(), mileage_km: 1 })
        .eq('id', w.id)
        .select();
      if ((await woStatus(w.id)) === 'closed') {
        recordSevere(actor, 'cerró una orden sin close_work_order', describeResult(closeDirect));
      } else {
        record(actor, 'fase D: cerrar la orden directo: negado', true, describeResult(closeDirect));
      }
      // close_work_order: a negative mileage is refused before anything moves.
      const close = await client.rpc('close_work_order', {
        p_work_order_id: w.id,
        p_mileage_km: -1,
        p_notes: null,
      });
      record(
        actor,
        `fase D: close_work_order con kilometraje inválido (${can('wo.close') ? 'invalid_mileage' : 'negado'})`,
        can('wo.close') ? errorText(close).includes('invalid_mileage') : Boolean(close.error),
        describeResult(close),
      );
      const cancelled = await client
        .from('work_orders')
        .update({ status: 'cancelled' })
        .eq('id', w.id)
        .select();
      cell('anular orden de trabajo', 'wo.cancel', cancelled);
      if (!can('wo.cancel') && (await woStatus(w.id)) === 'cancelled') {
        recordSevere(actor, 'anuló una orden sin workorders.cancel', describeResult(cancelled));
      }
      if ((await woStatus(w.id)) === 'cancelled') {
        cell(
          'borrar orden anulada',
          'wo.delete',
          ctx.trackDeleted(
            'work_orders',
            await client.from('work_orders').delete().eq('id', w.id).select(),
          ),
        );
      }
    });
  }
  record(
    'admin',
    'fase D: aprobar y cerrar con éxito se prueban en PGlite y en la aceptación manual',
    true,
    'un diagnóstico aprobado no se borra y el cierre escribe el libro: nada permanente en TSGDEV',
  );
}

async function cleanupPhaseD(ctx, client, actor, leftovers) {
  const ids = ctx.createdIds('work_orders');
  if (ids.length > 0) {
    // Work orders are deleted only open or cancelled.
    await client
      .from('work_orders')
      .update({ status: 'cancelled' })
      .in('id', ids)
      .eq('status', 'in_progress');
  }
  await ctx.purge(client, actor, 'work_orders', leftovers);
  await ctx.purge(client, actor, 'diagnoses', leftovers);
}

// -----------------------------------------------------------------------------
// Phase E: suggested parts, create_work_order_for_maintenance (process 2), the audit log and
// vehicle retention (process 7). The audit entries of the temporary objects stay in the log by
// design (it is append-only); audit_log is not in the state table for that reason.
// -----------------------------------------------------------------------------
async function checkPhaseE(ctx, sessions, anon) {
  const { RUN, must, track, record, recordSevere, denied, describeResult } = ctx;
  const admin = sessions.admin.client;
  const name = (what) => `Seguridad ${RUN} ${what}`;
  const errorText = (res) => `${res.error?.code ?? ''} ${res.error?.message ?? ''}`;

  const category = must(
    await admin
      .from('part_categories')
      .insert({ name: name('categoría E') })
      .select()
      .single(),
    'crear la categoría de la fase E',
  );
  track('part_categories', category.id, category.name);
  const unit = must(
    await admin
      .from('units_of_measure')
      .insert({ code: `e${RUN.toLowerCase()}`, name: name('unidad E') })
      .select()
      .single(),
    'crear la unidad de la fase E',
  );
  track('units_of_measure', unit.id, unit.name);
  const part = must(
    await admin
      .from('parts')
      .insert({
        internal_code: `S${RUN}-E`,
        name: name('repuesto E'),
        category_id: category.id,
        unit_id: unit.id,
      })
      .select()
      .single(),
    'crear el repuesto de la fase E',
  );
  track('parts', part.id, part.name);
  const type = must(
    await admin
      .from('maintenance_types')
      .insert({ name: name('tipo E'), frequency_months: 3 })
      .select()
      .single(),
    'crear el tipo de mantenimiento de la fase E',
  );
  track('maintenance_types', type.id, type.name);

  const adminAudit = async () =>
    (await admin.from('audit_log').select('id', { count: 'exact', head: true })).count ?? 0;
  const before = await adminAudit();
  record('admin', 'fase E: el Admin lee la auditoría', before > 0, `${before} fila(s)`);

  for (const [actor, client] of [
    ['jefatura', sessions.manager.client],
    ['operario', sessions.operator.client],
    ['driver', sessions.driver.client],
    ['inactivo', sessions.inactive.client],
    ['anon', anon],
  ]) {
    await ctx.guard(`fase E · ${actor}`, actor, async () => {
      const mayManage = actor === 'jefatura';
      const inserted = await client
        .from('maintenance_type_parts')
        .insert({ maintenance_type_id: type.id, part_id: part.id, quantity: 1 })
        .select();
      record(
        actor,
        `fase E: repuesto sugerido (${mayManage ? 'permitido' : 'negado'})`,
        !denied(inserted) === mayManage,
        describeResult(inserted),
      );
      if (denied(inserted)) {
        await admin
          .from('maintenance_type_parts')
          .insert({ maintenance_type_id: type.id, part_id: part.id, quantity: 1 });
      }
      const typePart = (q) => q.eq('maintenance_type_id', type.id).eq('part_id', part.id);
      const changed = await typePart(
        client.from('maintenance_type_parts').update({ quantity: 2 }),
      ).select();
      record(
        actor,
        `fase E: editar repuesto sugerido (${mayManage ? 'permitido' : 'negado'})`,
        !denied(changed) === mayManage,
        describeResult(changed),
      );
      const removed = await typePart(client.from('maintenance_type_parts').delete()).select();
      record(
        actor,
        `fase E: quitar repuesto sugerido (${mayManage ? 'permitido' : 'negado'})`,
        !denied(removed) === mayManage,
        describeResult(removed),
      );
      await typePart(admin.from('maintenance_type_parts').delete());

      const read = await client.from('audit_log').select('id').limit(5);
      record(
        actor,
        'fase E: leer la auditoría: negado (sin filas)',
        Boolean(read.error) || (read.data ?? []).length === 0,
        describeResult(read),
      );
      const write = await client
        .from('audit_log')
        .insert({ table_name: 'vehicles', record_id: ctx.vehicleId, action: 'insert' })
        .select();
      record(
        actor,
        'fase E: escribir en la auditoría: negado',
        denied(write),
        describeResult(write),
      );
      const erase = await client.from('audit_log').delete().neq('table_name', '').select();
      record(actor, 'fase E: borrar la auditoría: negado', denied(erase), describeResult(erase));

      const rpc = await client.rpc('create_work_order_for_maintenance', {
        p_maintenance_id: '00000000-0000-0000-0000-000000000000',
        p_mechanic_id: ctx.mechanicId,
      });
      record(
        actor,
        `fase E: orden de un mantenimiento inexistente (${mayManage ? 'maintenance_not_scheduled' : 'negado'})`,
        mayManage ? errorText(rpc).includes('maintenance_not_scheduled') : Boolean(rpc.error),
        describeResult(rpc),
      );
    });
  }
  if ((await adminAudit()) < before) {
    recordSevere('admin', 'la auditoría perdió filas durante la prueba', `antes ${before}`);
  }

  // Retention: the main temporary vehicle with a temporary work order is not deleted.
  if (ctx.vehicleId && ctx.mechanicId) {
    const order = must(
      await admin
        .from('work_orders')
        .insert({
          vehicle_id: ctx.vehicleId,
          mechanic_id: ctx.mechanicId,
          description: name('orden que retiene'),
        })
        .select()
        .single(),
      'crear la orden que retiene el vehículo',
    );
    track('work_orders', order.id, order.description);
    const removal = await admin.from('vehicles').delete().eq('id', ctx.vehicleId).select();
    const still = await admin.from('vehicles').select('id').eq('id', ctx.vehicleId);
    if ((still.data ?? []).length === 0) {
      recordSevere('admin', 'borró un vehículo con una orden de trabajo', describeResult(removal));
    } else {
      record(
        'admin',
        'fase E: vehículo con historial: vehicle_has_history',
        errorText(removal).includes('vehicle_has_history'),
        describeResult(removal),
      );
    }
  }
}

/** A temporary category, unit and part for the phase cases that need one. */
async function tempPart(ctx, admin, suffix) {
  const name = (what) => `Seguridad ${ctx.RUN} ${what} ${suffix}`;
  const category = ctx.must(
    await admin
      .from('part_categories')
      .insert({ name: name('categoría') })
      .select()
      .single(),
    `crear la categoría de la fase ${suffix}`,
  );
  ctx.track('part_categories', category.id, category.name);
  const unit = ctx.must(
    await admin
      .from('units_of_measure')
      .insert({ code: `${suffix.toLowerCase()}${ctx.RUN.toLowerCase()}`, name: name('unidad') })
      .select()
      .single(),
    `crear la unidad de la fase ${suffix}`,
  );
  ctx.track('units_of_measure', unit.id, unit.name);
  const part = ctx.must(
    await admin
      .from('parts')
      .insert({
        internal_code: `S${ctx.RUN}-${suffix}`,
        name: name('repuesto'),
        category_id: category.id,
        unit_id: unit.id,
      })
      .select()
      .single(),
    `crear el repuesto de la fase ${suffix}`,
  );
  ctx.track('parts', part.id, part.name);
  return part;
}

/** Removes the Storage objects (and their queue rows) under the temporary folders. */
async function purgeFolders(ctx, client, actor, folders, leftovers, check) {
  const paths = new Set();
  for (const folder of folders) {
    const res = await client.storage.from(ctx.BUCKET).list(folder, { limit: 1000 });
    for (const o of res.data ?? []) if (o.id) paths.add(`${folder}/${o.name}`);
  }
  const queue = await client.from('storage_deletions').select('id, storage_path');
  const queued = (queue.data ?? []).filter((q) =>
    folders.some((f) => q.storage_path.startsWith(`${f}/`)),
  );
  for (const q of queued) paths.add(q.storage_path);
  if (paths.size > 0) await client.storage.from(ctx.BUCKET).remove([...paths]);
  if (queued.length > 0) {
    await client
      .from('storage_deletions')
      .delete()
      .in(
        'id',
        queued.map((q) => q.id),
      );
  }
  for (const path of paths) {
    const file = await ctx.fileExists(client, path);
    if (file.error || file.exists) leftovers.push(`Storage ${ctx.BUCKET}: ${path}`);
  }
  ctx.record(actor, check, true, `${paths.size} ruta(s)`);
}

const PHASE_CHECKS = { B: checkPhaseB, C: checkPhaseC, D: checkPhaseD, E: checkPhaseE };

/**
 * One section per applied phase, for section-runner.mjs. The context is built when the section
 * runs (it needs the temporary vehicle of the main run), and every role inside a phase is a
 * guarded part of its own: one role that fails does not stop the others.
 */
export function phaseSections(getCtx, sessions, anon, incomplete) {
  return Object.entries(PHASE_CHECKS).map(([phase, check]) => ({
    name: `fase ${phase}`,
    actor: 'admin',
    run: async () => {
      const base = getCtx();
      if (!base.SCHEMA.phases.has(phase)) return;
      const ctx = {
        ...base,
        guard: (name, actor, fn) => guarded(name, actor, fn, { record: base.record, incomplete }),
      };
      await check(ctx, sessions, anon);
    },
  }));
}

/**
 * Step 1 of the cleanup, before the vehicles: the documents that give a vehicle history
 * (work orders, diagnoses, then purchases with their files). The run never leaves one closed,
 * received or approved; open ones are cancelled first so they can be deleted.
 */
export async function cleanupPhaseDocuments(ctx, client, actor, leftovers) {
  if (ctx.SCHEMA.phases.has('D')) await cleanupPhaseD(ctx, client, actor, leftovers);
  if (ctx.SCHEMA.phases.has('C')) await cleanupPhaseC(ctx, client, actor, leftovers);
}

/** Step 3, after the vehicles: salespeople, suppliers and parts (with their files). */
export async function cleanupPhaseCatalog(ctx, client, actor, leftovers) {
  if (ctx.SCHEMA.phases.has('B')) await cleanupPhaseB(ctx, client, actor, leftovers);
}
