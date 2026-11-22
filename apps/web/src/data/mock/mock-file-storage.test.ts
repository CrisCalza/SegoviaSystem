import { describe, expect, it } from 'vitest';
import { makeFile, testFileStorage } from './test-utils';

describe('MockFileStorage (IndexedDB via idb-keyval)', () => {
  it('stores and reads back the exact bytes and type', async () => {
    const files = testFileStorage();
    const ref = await files.put(makeFile('a.pdf', 'application/pdf', 1000, 42));
    expect(ref).toMatchObject({ fileName: 'a.pdf', mimeType: 'application/pdf', sizeBytes: 1000 });

    const blob = await files.get(ref.id);
    expect(blob?.type).toBe('application/pdf');
    const bytes = new Uint8Array(await blob!.arrayBuffer());
    expect(bytes.length).toBe(1000);
    expect(bytes.every((b) => b === 42)).toBe(true);
  });

  it('survives a new instance on the same database', async () => {
    const name = `persist-${crypto.randomUUID()}`;
    const ref = await testFileStorage(name).put(makeFile('a.png', 'image/png', 10));
    expect(await testFileStorage(name).get(ref.id)).not.toBeNull();
  });

  it('removes files (and ignores missing ones)', async () => {
    const files = testFileStorage();
    const ref = await files.put(makeFile('a.png', 'image/png', 10));
    await files.remove(ref.id);
    expect(await files.get(ref.id)).toBeNull();
    await expect(files.remove('missing')).resolves.toBeUndefined();
  });

  it('clear() deletes everything', async () => {
    const files = testFileStorage();
    const a = await files.put(makeFile('a.png', 'image/png', 10));
    const b = await files.put(makeFile('b.png', 'image/png', 10));
    await files.clear();
    expect(await files.get(a.id)).toBeNull();
    expect(await files.get(b.id)).toBeNull();
  });

  it('reports monotonic progress ending at 1, also for empty files', async () => {
    const files = testFileStorage();
    const steps: number[] = [];
    await files.put(makeFile('a.png', 'image/png', 1001), { onProgress: (p) => steps.push(p) });
    expect(steps[0]).toBe(0);
    expect(steps.at(-1)).toBe(1);
    expect(steps).toEqual([...steps].sort((x, y) => x - y));

    const empty: number[] = [];
    await files.put(makeFile('vacio.png', 'image/png', 0), { onProgress: (p) => empty.push(p) });
    expect(empty).toEqual([0, 1]);
  });
});
