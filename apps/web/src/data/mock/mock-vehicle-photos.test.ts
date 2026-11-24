import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_VEHICLE_PHOTOS, NotFoundError, PhotoLimitError } from '../types';
import { makeFile, testServices } from './test-utils';

const VEHICLE = 'veh-1-04';
const jpg = (name: string, size = 300) => makeFile(name, 'image/jpeg', size);

describe('vehicle photos and plate image (mock)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('seed vehicles start without photos or plate image', async () => {
    const all = await testServices().services.vehicles.listAll();
    expect(all.every((v) => v.photos.length === 0 && v.plateImage === null)).toBe(true);
  });

  it('adds photos with progress; the first one is primary and files are stored', async () => {
    const { services, files } = testServices();
    const progress: number[] = [];
    const one = await services.vehicles.addPhoto(VEHICLE, jpg('frente.jpg', 4000), {
      onProgress: (p) => progress.push(p),
    });
    expect(progress[0]).toBe(0);
    expect(progress.at(-1)).toBe(1);

    const two = await services.vehicles.addPhoto(VEHICLE, jpg('lado.jpg'));
    expect(two.photos.map((p) => [p.file.fileName, p.isPrimary])).toEqual([
      ['frente.jpg', true],
      ['lado.jpg', false],
    ]);
    expect((await files.get(one.photos[0]!.file.id))?.size).toBe(4000);
    // Persisted: a fresh read sees the same photos.
    expect((await services.vehicles.getById(VEHICLE))?.photos).toHaveLength(2);
  });

  it('marks another photo as primary (only one primary at a time)', async () => {
    const { vehicles } = testServices().services;
    await vehicles.addPhoto(VEHICLE, jpg('a.jpg'));
    const withTwo = await vehicles.addPhoto(VEHICLE, jpg('b.jpg'));
    const second = withTwo.photos[1]!;

    const updated = await vehicles.setPrimaryPhoto(VEHICLE, second.id);
    expect(updated.photos.filter((p) => p.isPrimary).map((p) => p.id)).toEqual([second.id]);
    await expect(vehicles.setPrimaryPhoto(VEHICLE, 'photo-missing')).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('removing the primary photo deletes its file and promotes the oldest remaining', async () => {
    const { services, files } = testServices();
    const { vehicles } = services;
    await vehicles.addPhoto(VEHICLE, jpg('a.jpg'));
    await vehicles.addPhoto(VEHICLE, jpg('b.jpg'));
    const withThree = await vehicles.addPhoto(VEHICLE, jpg('c.jpg'));
    const [a, b, c] = withThree.photos;

    const afterRemove = await vehicles.removePhoto(VEHICLE, a!.id);
    expect(afterRemove.photos.map((p) => [p.id, p.isPrimary])).toEqual([
      [b!.id, true],
      [c!.id, false],
    ]);
    expect(await files.get(a!.file.id)).toBeNull();

    // Removing a non-primary photo keeps the current primary.
    const afterSecond = await vehicles.removePhoto(VEHICLE, c!.id);
    expect(afterSecond.photos.map((p) => [p.id, p.isPrimary])).toEqual([[b!.id, true]]);
  });

  it(`refuses more than ${MAX_VEHICLE_PHOTOS} photos and leaves no orphan file`, async () => {
    const { services, files } = testServices();
    const { vehicles } = services;
    for (let i = 0; i < MAX_VEHICLE_PHOTOS; i++) {
      await vehicles.addPhoto(VEHICLE, jpg(`f${i}.jpg`, 10));
    }
    await expect(vehicles.addPhoto(VEHICLE, jpg('extra.jpg', 10))).rejects.toBeInstanceOf(
      PhotoLimitError,
    );
    const full = (await vehicles.getById(VEHICLE))!;
    expect(full.photos).toHaveLength(MAX_VEHICLE_PHOTOS);
    const storedIds = new Set(full.photos.map((p) => p.file.id));
    for (const id of storedIds) expect(await files.get(id)).not.toBeNull();
  });

  it('rolls back parallel uploads that exceed the limit', async () => {
    const { services } = testServices();
    const { vehicles } = services;
    for (let i = 0; i < MAX_VEHICLE_PHOTOS - 1; i++) {
      await vehicles.addPhoto(VEHICLE, jpg(`f${i}.jpg`, 10));
    }
    const results = await Promise.allSettled([
      vehicles.addPhoto(VEHICLE, jpg('x.jpg', 10)),
      vehicles.addPhoto(VEHICLE, jpg('y.jpg', 10)),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected');
    expect(rejected?.status === 'rejected' && rejected.reason).toBeInstanceOf(PhotoLimitError);
    expect((await vehicles.getById(VEHICLE))?.photos).toHaveLength(MAX_VEHICLE_PHOTOS);
  });

  it('sets, replaces (deleting the old file) and removes the plate image', async () => {
    const { services, files } = testServices();
    const { vehicles } = services;
    const first = await vehicles.setPlateImage(VEHICLE, makeFile('placa.png', 'image/png', 200));
    const firstRef = first.plateImage!;
    expect(firstRef).toMatchObject({ fileName: 'placa.png', mimeType: 'image/png' });

    const second = await vehicles.setPlateImage(VEHICLE, jpg('placa2.jpg'));
    expect(second.plateImage?.fileName).toBe('placa2.jpg');
    expect(await files.get(firstRef.id)).toBeNull();

    const cleared = await vehicles.removePlateImage(VEHICLE);
    expect(cleared.plateImage).toBeNull();
    expect(await files.get(second.plateImage!.id)).toBeNull();
  });

  it('deleting a vehicle deletes the card, every photo and the plate image files', async () => {
    const { services, files } = testServices();
    const { vehicles } = services;
    await vehicles.setCirculationCard(VEHICLE, makeFile('tarjeta.pdf', 'application/pdf', 100));
    await vehicles.addPhoto(VEHICLE, jpg('a.jpg'));
    await vehicles.addPhoto(VEHICLE, jpg('b.jpg'));
    const full = await vehicles.setPlateImage(VEHICLE, jpg('placa.jpg'));
    const fileIds = [
      full.circulationCard!.id,
      full.plateImage!.id,
      ...full.photos.map((p) => p.file.id),
    ];
    expect(fileIds).toHaveLength(4);
    for (const id of fileIds) expect(await files.get(id)).not.toBeNull();

    await vehicles.remove(VEHICLE);
    expect(await vehicles.getById(VEHICLE)).toBeNull();
    for (const id of fileIds) expect(await files.get(id)).toBeNull();
  });
});
