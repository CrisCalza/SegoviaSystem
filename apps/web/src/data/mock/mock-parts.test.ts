import { beforeEach, describe, expect, it } from 'vitest';
import { createSeedData } from '../seed';
import { NotFoundError, type CreatePartInput, type FileStorage } from '../types';
import { makeFile, testFileStorage, testServices } from './test-utils';

const partInput = (overrides: Partial<CreatePartInput> = {}): CreatePartInput => ({
  vehicleId: 'veh-1-02',
  name: 'Filtro de aire',
  partNumber: 'FA-1',
  purchasedFrom: 'Repuestos Ejemplo Norte',
  purchasedOn: '2026-11-01',
  quantity: 1,
  unitCostUsd: 20,
  notes: null,
  ...overrides,
});

/** Counts files actually stored in IndexedDB. */
async function fileExists(files: FileStorage, id: string) {
  return (await files.get(id)) !== null;
}

describe('parts seed', () => {
  const now = new Date(2026, 10, 23);
  const seed = createSeedData(now);

  it('has 8 parts for F1-001 and 0–4 for every other vehicle, without attachments', () => {
    const byVehicle = new Map<string, number>();
    for (const p of seed.parts) byVehicle.set(p.vehicleId, (byVehicle.get(p.vehicleId) ?? 0) + 1);
    expect(byVehicle.get('veh-1-01')).toBe(8);
    for (const v of seed.vehicles.filter((v) => v.id !== 'veh-1-01')) {
      const n = byVehicle.get(v.id) ?? 0;
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(4);
    }
    expect(new Set(byVehicle.values()).size).toBeGreaterThan(2); // varied
    expect(seed.partAttachments).toEqual([]);
  });

  it('dates fall within the last 12 months and every part has code, store, quantity and cost', () => {
    const oldest = new Date(now);
    oldest.setFullYear(oldest.getFullYear() - 1);
    for (const p of seed.parts) {
      const d = new Date(`${p.purchasedOn}T00:00:00`);
      expect(d.getTime()).toBeGreaterThan(oldest.getTime());
      expect(d.getTime()).toBeLessThanOrEqual(now.getTime());
      expect(p.partNumber).toBeTruthy();
      expect(p.purchasedFrom).toBeTruthy();
      expect(p.quantity).toBeGreaterThan(0);
      expect(p.unitCostUsd).toBeGreaterThanOrEqual(0);
    }
    expect(new Set(seed.parts.map((p) => p.id)).size).toBe(seed.parts.length);
  });
});

describe('MockPartRepository', () => {
  beforeEach(() => localStorage.clear());

  it('creates, reads, updates and deletes a part', async () => {
    const { parts } = testServices().services;
    const created = await parts.create(partInput());
    expect(await parts.getById(created.id)).toEqual(created);

    const updated = await parts.update(created.id, { quantity: 2.5, unitCostUsd: null });
    expect(updated).toMatchObject({ quantity: 2.5, unitCostUsd: null, name: 'Filtro de aire' });

    await parts.remove(created.id);
    expect(await parts.getById(created.id)).toBeNull();
    await expect(parts.remove(created.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('rejects parts for a missing vehicle', async () => {
    const { parts } = testServices().services;
    await expect(parts.create(partInput({ vehicleId: 'nope' }))).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('lists a vehicle parts newest first with the attachment count', async () => {
    const { parts } = testServices().services;
    const list = await parts.listByVehicle('veh-1-01');
    expect(list).toHaveLength(8);
    const dates = list.map((p) => p.purchasedOn ?? '');
    expect(dates).toEqual([...dates].sort().reverse());
    expect(list.every((p) => p.attachmentCount === 0)).toBe(true);

    await parts.addAttachment(list[0]!.id, makeFile('f.pdf', 'application/pdf', 10), 'invoice');
    await parts.addAttachment(list[0]!.id, makeFile('f.png', 'image/png', 10), 'photo');
    expect((await parts.listByVehicle('veh-1-01'))[0]?.attachmentCount).toBe(2);
  });

  it('adds, reclassifies and removes attachments (deleting the file)', async () => {
    const { services, files } = testServices();
    const { parts } = services;
    const part = await parts.create(partInput());

    const progress: number[] = [];
    const att = await parts.addAttachment(
      part.id,
      makeFile('factura.pdf', 'application/pdf', 300),
      'invoice',
      { onProgress: (p) => progress.push(p) },
    );
    expect(att).toMatchObject({ partId: part.id, kind: 'invoice' });
    expect(att.file).toMatchObject({
      fileName: 'factura.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 300,
    });
    expect(progress.at(-1)).toBe(1);
    expect(await fileExists(files, att.file.id)).toBe(true);

    expect((await parts.updateAttachment(att.id, { kind: 'other' })).kind).toBe('other');
    expect((await parts.listAttachments(part.id))[0]?.kind).toBe('other');

    await parts.removeAttachment(att.id);
    expect(await parts.listAttachments(part.id)).toEqual([]);
    expect(await fileExists(files, att.file.id)).toBe(false);
  });

  it('keeps the part and records nothing when an upload fails', async () => {
    const files = testFileStorage();
    files.put = () => Promise.reject(new Error('disk full'));
    const { parts } = testServices(files).services;
    const part = await parts.create(partInput());

    await expect(
      parts.addAttachment(part.id, makeFile('x.png', 'image/png', 10), 'photo'),
    ).rejects.toThrow('disk full');
    expect(await parts.getById(part.id)).not.toBeNull();
    expect(await parts.listAttachments(part.id)).toEqual([]);
  });

  it('deleting a part deletes its attachments and their files', async () => {
    const { services, files } = testServices();
    const { parts } = services;
    const part = await parts.create(partInput());
    const a = await parts.addAttachment(part.id, makeFile('a.png', 'image/png', 10), 'photo');
    const b = await parts.addAttachment(
      part.id,
      makeFile('b.pdf', 'application/pdf', 10),
      'invoice',
    );

    await parts.remove(part.id);
    expect(await parts.listAttachments(part.id)).toEqual([]);
    expect(await fileExists(files, a.file.id)).toBe(false);
    expect(await fileExists(files, b.file.id)).toBe(false);
  });
});

describe('vehicle delete cascade', () => {
  it('deletes parts, part attachments, their files, maintenances and the card file', async () => {
    const { services, files } = testServices();
    const { vehicles, parts, maintenances } = services;
    const [p1, p2] = await parts.listByVehicle('veh-1-01');
    const a1 = await parts.addAttachment(
      p1!.id,
      makeFile('a.pdf', 'application/pdf', 10),
      'invoice',
    );
    const a2 = await parts.addAttachment(p2!.id, makeFile('b.png', 'image/png', 10), 'photo');
    const card = (await vehicles.setCirculationCard('veh-1-01', makeFile('t.png', 'image/png', 10)))
      .circulationCard!;
    // Another vehicle's attachment must survive.
    const [other] = await parts.listByVehicle('veh-1-02');
    const keep = other
      ? await parts.addAttachment(other.id, makeFile('k.png', 'image/png', 10), 'photo')
      : null;

    await vehicles.remove('veh-1-01');

    expect(await parts.listByVehicle('veh-1-01')).toEqual([]);
    expect(await parts.listAttachments(p1!.id)).toEqual([]);
    expect(await maintenances.listByVehicle('veh-1-01')).toEqual([]);
    for (const id of [a1.file.id, a2.file.id, card.id]) {
      expect(await fileExists(files, id)).toBe(false);
    }
    if (keep) expect(await fileExists(files, keep.file.id)).toBe(true);
  });
});
