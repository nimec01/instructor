import type { InstructionRepository } from './repository';
import type { InstructionRecord } from './types';

/**
 * In-memory implementation used as the default driver in unit tests and as a
 * reference for how the repository storage behavior behaves.
 */
export class MemoryInstructionRepository implements InstructionRepository {
  private readonly records = new Map<string, InstructionRecord>();
  private readonly deletedIds = new Set<string>();

  async list(): Promise<InstructionRecord[]> {
    return Array.from(this.records.values())
      .filter(record => !this.deletedIds.has(record.id))
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async getById(id: string): Promise<InstructionRecord | null> {
    return this.deletedIds.has(id)
      ? null
      : this.records.get(id) ?? null;
  }

  async getByIdForReference(id: string) {
    if (this.deletedIds.has(id))
      return { status: 'deleted' as const };

    const record = this.records.get(id);
    if (!record)
      return { status: 'not_found' as const };
    if (!(record.permissions?.canReference ?? record.allowReference))
      return { status: 'forbidden' as const };

    return { status: 'allowed' as const, record };
  }

  async hasReferences(id: string): Promise<boolean> {
    for (const record of this.records.values()) {
      if (!this.deletedIds.has(record.id)
        && record.instruction.steps.some(step => step.instruction === id)) {
        return true;
      }
    }

    return false;
  }

  async create(record: InstructionRecord): Promise<InstructionRecord> {
    this.records.set(record.id, record);
    return record;
  }

  async update(record: InstructionRecord): Promise<InstructionRecord | null> {
    if (!this.records.has(record.id) || this.deletedIds.has(record.id)) {
      return null;
    }

    this.records.set(record.id, record);
    return record;
  }

  async delete(id: string): Promise<boolean> {
    return (await this.deleteWithMedia(id)).deleted;
  }

  async deleteWithMedia(id: string) {
    const record = this.records.get(id);
    if (!record || this.deletedIds.has(id))
      return { deleted: false, objectKeys: [] };

    if (await this.hasReferences(id)) {
      const tombstone: InstructionRecord = {
        ...record,
        instruction: { name: 'Deleted instruction', steps: [] },
        yaml: 'name: Deleted instruction\nsteps: []\n',
        name: 'Deleted instruction',
        stepCount: 0,
        allowReference: false,
      };
      this.records.set(id, tombstone);
      this.deletedIds.add(id);
      return { deleted: true, objectKeys: [] };
    }

    this.records.delete(id);
    return { deleted: true, objectKeys: [] };
  }
}
