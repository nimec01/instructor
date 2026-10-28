import type { InstructionRepository } from './repository';
import type { InstructionRecord } from './types';

/**
 * In-memory implementation used as the default driver in unit tests and as a
 * reference for how the repository storage behavior behaves.
 */
export class MemoryInstructionRepository implements InstructionRepository {
  private readonly records = new Map<string, InstructionRecord>();

  async list(): Promise<InstructionRecord[]> {
    return [
      ...this.records.values(),
    ].sort((left, right) => left.name.localeCompare(right.name));
  }

  async getById(id: string): Promise<InstructionRecord | null> {
    return this.records.get(id) ?? null;
  }

  async create(record: InstructionRecord): Promise<InstructionRecord> {
    this.records.set(record.id, record);
    return record;
  }

  async update(record: InstructionRecord): Promise<InstructionRecord | null> {
    if (!this.records.has(record.id)) {
      return null;
    }

    this.records.set(record.id, record);
    return record;
  }

  async delete(id: string): Promise<boolean> {
    return this.records.delete(id);
  }
}
