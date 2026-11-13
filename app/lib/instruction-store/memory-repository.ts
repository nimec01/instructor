import type { InstructionRepository } from './repository';
import type { InstructionRecord } from './types';
import { createCascadingTimestampPropagationPlan } from './ancestor-propagation';
import { nextCascadingTimestamp } from './cascading-timestamp';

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
    const existing = this.records.get(record.id);
    if (!existing || this.deletedIds.has(record.id)) {
      return null;
    }

    const updated = {
      ...record,
      cascadingUpdatedAt: nextCascadingTimestamp(
        existing.cascadingUpdatedAt,
        record.cascadingUpdatedAt,
      ),
    };
    this.records.set(record.id, updated);
    this.updateReferringAncestors(record.id, updated.cascadingUpdatedAt);
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    return (await this.deleteWithMedia(id)).deleted;
  }

  async deleteWithMedia(id: string) {
    const record = this.records.get(id);
    if (!record || this.deletedIds.has(id))
      return { deleted: false, objectKeys: [] };

    if (await this.hasReferences(id)) {
      const now = new Date();
      const tombstone: InstructionRecord = {
        ...record,
        instruction: { name: 'Deleted instruction', steps: [] },
        yaml: 'name: Deleted instruction\nsteps: []\n',
        name: 'Deleted instruction',
        stepCount: 0,
        allowReference: false,
        updatedAt: now,
        cascadingUpdatedAt: nextCascadingTimestamp(record.cascadingUpdatedAt, now),
      };
      this.records.set(id, tombstone);
      this.deletedIds.add(id);
      this.updateReferringAncestors(id, tombstone.cascadingUpdatedAt);
      return { deleted: true, objectKeys: [] };
    }

    this.records.delete(id);
    return { deleted: true, objectKeys: [] };
  }

  private updateReferringAncestors(id: string, timestamp: Date | string): void {
    const parentsByReferencedId = new Map<string, Set<string>>();
    const discovered = new Set([id]);
    const pendingIds = [id];

    while (pendingIds.length > 0) {
      const referencedId = pendingIds.pop()!;
      for (const [parentId, parent] of this.records) {
        if (this.deletedIds.has(parentId)
          || !parent.instruction.steps.some(step => step.instruction === referencedId)) {
          continue;
        }

        const parents = parentsByReferencedId.get(referencedId) ?? new Set<string>();
        parents.add(parentId);
        parentsByReferencedId.set(referencedId, parents);

        if (!discovered.has(parentId)) {
          discovered.add(parentId);
          pendingIds.push(parentId);
        }
      }
    }

    const plan = createCascadingTimestampPropagationPlan(id, parentsByReferencedId);
    const timestampById = new Map([
      [
        id,
        toMilliseconds(timestamp),
      ],
    ]);
    for (const parentId of plan.orderedIds.slice(1)) {
      const parent = this.records.get(parentId);
      const childTimestamps = [
        ...(plan.referencedIdsByParentId.get(parentId) ?? []),
      ]
        .map(childId => timestampById.get(childId))
        .filter((childTimestamp): childTimestamp is number => childTimestamp !== undefined);
      if (!parent || childTimestamps.length === 0)
        throw new Error(`Unable to propagate cascading timestamp to instruction ${parentId}`);

      const cascadingUpdatedAt = nextCascadingTimestamp(
        parent.cascadingUpdatedAt,
        new Date(Math.max(...childTimestamps)),
      );
      this.records.set(parentId, { ...parent, cascadingUpdatedAt });
      timestampById.set(parentId, cascadingUpdatedAt.getTime());
    }
  }
}

function toMilliseconds(value: Date | string): number {
  return typeof value === 'string'
    ? new Date(value).getTime()
    : value.getTime();
}
