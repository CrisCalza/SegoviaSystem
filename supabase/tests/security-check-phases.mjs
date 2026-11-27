// Security check of the phases B to E (docs/spec), loaded by security-check.mjs.
//
// Each phase runs only when its migration is in the database (security-check.mjs detects it),
// so every group of migrations can be checked right after its push. Same rules as the main
// script: every case targets temporary objects the Admin created for this run (names with
// "Seguridad <RUN>"), never sample data; what a denied call must not change is checked again
// by the Admin (GRAVE when it changed); everything created is in the ledger and the cleanup
// deletes exactly that.

/** The first table of each phase: if it answers, the phase is applied. */
export const PHASE_PROBE = { B: 'suppliers', C: 'purchase_orders' };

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
};
export const PHASE_VIEWS = {
  B: ['salesperson_current_branch'],
  C: ['inventory_stock', 'purchase_order_totals', 'part_last_purchase_price'],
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
    await checkPhaseBActor(ctx, actor, client, b, admin);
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
  jefatura: new Set(['create', 'edit', 'cancel', 'delete', 'adjust']),
  operario: new Set(['create', 'edit']),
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
    const can = (what) => C_ALLOWED[actor].has(what);
    const cell = (check, what, res) => {
      const went = !denied(res);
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
    if (!denied(created)) for (const r of created.data) ctx.track('purchase_orders', r.id, r.notes);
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

    const sent = await c.order('sent');
    const direct = await client
      .from('purchase_orders')
      .update({ status: 'received', received_on: ctx.svToday(), invoice_number: 'X' })
      .eq('id', sent.id)
      .select();
    if ((await statusOf(sent.id)) === 'received') {
      recordSevere(actor, 'recibió una compra sin receive_purchase_order', describeResult(direct));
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
}

export async function checkPhases(ctx, sessions, anon) {
  if (ctx.SCHEMA.phases.has('B')) await checkPhaseB(ctx, sessions, anon);
  if (ctx.SCHEMA.phases.has('C')) await checkPhaseC(ctx, sessions, anon);
}

export async function cleanupPhases(ctx, client, actor, leftovers) {
  // Later phases first: their rows point to the earlier ones (restrict).
  if (ctx.SCHEMA.phases.has('C')) await cleanupPhaseC(ctx, client, actor, leftovers);
  if (ctx.SCHEMA.phases.has('B')) await cleanupPhaseB(ctx, client, actor, leftovers);
}
