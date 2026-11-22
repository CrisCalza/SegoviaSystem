import type { Part, PartAttachment } from '@/domain';
import {
  NotFoundError,
  type CreatePartAttachmentInput,
  type CreatePartInput,
  type PartRepository,
  type UpdatePartInput,
} from '../types';
import { clone, newId, nowIso, type MockDatabase } from './mock-database';

export class MockPartRepository implements PartRepository {
  constructor(private readonly db: MockDatabase) {}

  async listByVehicle(vehicleId: string): Promise<Part[]> {
    const rows = this.db.read().parts.filter((p) => p.vehicleId === vehicleId);
    return clone(rows.sort((a, b) => a.name.localeCompare(b.name, 'es')));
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
    if (!this.db.read().parts.some((p) => p.id === id)) throw new NotFoundError('Part', id);
    this.db.write((t) => {
      t.parts = t.parts.filter((p) => p.id !== id);
      t.partAttachments = t.partAttachments.filter((a) => a.partId !== id);
    });
  }

  async listAttachments(partId: string): Promise<PartAttachment[]> {
    return clone(this.db.read().partAttachments.filter((a) => a.partId === partId));
  }

  async addAttachment(input: CreatePartAttachmentInput): Promise<PartAttachment> {
    if (!this.db.read().parts.some((p) => p.id === input.partId)) {
      throw new NotFoundError('Part', input.partId);
    }
    const attachment: PartAttachment = { ...input, id: newId('att'), createdAt: nowIso() };
    this.db.write((t) => {
      t.partAttachments.push(attachment);
    });
    return clone(attachment);
  }

  async removeAttachment(id: string): Promise<void> {
    if (!this.db.read().partAttachments.some((a) => a.id === id)) {
      throw new NotFoundError('PartAttachment', id);
    }
    this.db.write((t) => {
      t.partAttachments = t.partAttachments.filter((a) => a.id !== id);
    });
  }
}
