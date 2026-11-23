import type { AttachmentKind, Part, PartAttachment, PartWithStats } from '@/domain';
import {
  NotFoundError,
  type CreatePartInput,
  type FileStorage,
  type PartRepository,
  type UpdatePartAttachmentInput,
  type UpdatePartInput,
  type UploadFile,
  type UploadOptions,
} from '../types';
import { clone, newId, nowIso, type MockDatabase } from './mock-database';

export class MockPartRepository implements PartRepository {
  constructor(
    private readonly db: MockDatabase,
    private readonly files: FileStorage,
  ) {}

  async listByVehicle(vehicleId: string): Promise<PartWithStats[]> {
    const { parts, partAttachments } = this.db.read();
    const counts = new Map<string, number>();
    for (const a of partAttachments) counts.set(a.partId, (counts.get(a.partId) ?? 0) + 1);
    return clone(
      parts
        .filter((p) => p.vehicleId === vehicleId)
        // Newest purchase first; undated parts last.
        .sort((a, b) => (b.purchasedOn ?? '').localeCompare(a.purchasedOn ?? ''))
        .map((p) => ({ ...p, attachmentCount: counts.get(p.id) ?? 0 })),
    );
  }

  async getById(id: string): Promise<Part | null> {
    const part = this.db.read().parts.find((p) => p.id === id);
    return part ? clone(part) : null;
  }

  async create(input: CreatePartInput): Promise<Part> {
    if (!this.db.read().vehicles.some((v) => v.id === input.vehicleId)) {
      throw new NotFoundError('Vehicle', input.vehicleId);
    }
    const now = nowIso();
    const part: Part = { ...input, id: newId('part'), createdAt: now, updatedAt: now };
    this.db.write((t) => {
      t.parts.push(part);
    });
    return clone(part);
  }

  async update(id: string, input: UpdatePartInput): Promise<Part> {
    const current = this.db.read().parts.find((p) => p.id === id);
    if (!current) throw new NotFoundError('Part', id);
    const updated: Part = { ...current, ...input, id, updatedAt: nowIso() };
    this.db.write((t) => {
      t.parts = t.parts.map((p) => (p.id === id ? updated : p));
    });
    return clone(updated);
  }

  async remove(id: string): Promise<void> {
    const { parts, partAttachments } = this.db.read();
    if (!parts.some((p) => p.id === id)) throw new NotFoundError('Part', id);
    const fileIds = partAttachments.filter((a) => a.partId === id).map((a) => a.file.id);
    this.db.write((t) => {
      t.parts = t.parts.filter((p) => p.id !== id);
      t.partAttachments = t.partAttachments.filter((a) => a.partId !== id);
    });
    await Promise.all(fileIds.map((fileId) => this.files.remove(fileId)));
  }

  async listAttachments(partId: string): Promise<PartAttachment[]> {
    return clone(
      this.db
        .read()
        .partAttachments.filter((a) => a.partId === partId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    );
  }

  async addAttachment(
    partId: string,
    file: UploadFile,
    kind: AttachmentKind,
    options?: UploadOptions,
  ): Promise<PartAttachment> {
    this.requirePart(partId);
    // Upload first: if it fails, nothing is recorded and the part is untouched.
    const ref = await this.files.put(file, options);
    if (!this.db.read().parts.some((p) => p.id === partId)) {
      // The part was deleted during the upload: do not leave an orphan file.
      await this.files.remove(ref.id);
      throw new NotFoundError('Part', partId);
    }
    const attachment: PartAttachment = {
      id: newId('att'),
      partId,
      kind,
      file: ref,
      createdAt: nowIso(),
    };
    this.db.write((t) => {
      t.partAttachments.push(attachment);
    });
    return clone(attachment);
  }

  async updateAttachment(id: string, input: UpdatePartAttachmentInput): Promise<PartAttachment> {
    const current = this.db.read().partAttachments.find((a) => a.id === id);
    if (!current) throw new NotFoundError('PartAttachment', id);
    const updated: PartAttachment = { ...current, kind: input.kind };
    this.db.write((t) => {
      t.partAttachments = t.partAttachments.map((a) => (a.id === id ? updated : a));
    });
    return clone(updated);
  }

  async removeAttachment(id: string): Promise<void> {
    const current = this.db.read().partAttachments.find((a) => a.id === id);
    if (!current) throw new NotFoundError('PartAttachment', id);
    this.db.write((t) => {
      t.partAttachments = t.partAttachments.filter((a) => a.id !== id);
    });
    await this.files.remove(current.file.id);
  }

  private requirePart(id: string): Part {
    const part = this.db.read().parts.find((p) => p.id === id);
    if (!part) throw new NotFoundError('Part', id);
    return part;
  }
}
