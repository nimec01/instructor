import type { InstructionRepository } from './repository';
import type { InstructionRecord } from './types';
import { createCascadingTimestampPropagationPlan } from './ancestor-propagation';
import { latestCascadingTimestamp, nextCascadingTimestamp, nextCascadingTimestampAfterReferences } from './cascading-timestamp';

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
    const saved = this.includeReferenceTimestamps(record);
    this.records.set(saved.id, saved);
    return saved;
  }

  async update(record: InstructionRecord): Promise<InstructionRecord | null> {
    const existing = this.records.get(record.id);
    if (!existing || this.deletedIds.has(record.id)) {
      return null;
    }

    const updated = this.includeReferenceTimestamps({
      ...record,
      cascadingUpdatedAt: nextCascadingTimestamp(
        existing.cascadingUpdatedAt,
        record.cascadingUpdatedAt,
      ),
    });
    this.records.set(record.id, updated);
    await this.updateReferringAncestors(record.id, updated.cascadingUpdatedAt);
    return updated;
  }

  private includeReferenceTimestamps(record: InstructionRecord): InstructionRecord {
    const referencedTimestamps = record.instruction.steps
      .map(step => step.instruction)
      .filter((id): id is string => Boolean(id))
      .map(id => this.records.get(id)?.cascadingUpdatedAt)
      .filter((timestamp): timestamp is Date | string => timestamp !== undefined);
    return {
      ...record,
      cascadingUpdatedAt: latestCascadingTimestamp(record.cascadingUpdatedAt, referencedTimestamps),
    };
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
      await this.updateReferringAncestors(id, tombstone.cascadingUpdatedAt);
      return { deleted: true, objectKeys: [] };
    }

    this.records.delete(id);
    return { deleted: true, objectKeys: [] };
  }

  private async updateReferringAncestors(id: string, timestamp: Date | string): Promise<void> {
    const plan = await createCascadingTimestampPropagationPlan(id, (referencedIds) => {
      const parentsByReferencedId = new Map<string, Set<string>>();
      for (const referencedId of referencedIds)
        parentsByReferencedId.set(referencedId, new Set());

      for (const [parentId, parent] of this.records) {
        if (this.deletedIds.has(parentId))
          continue;

        for (const referencedId of referencedIds) {
          if (parent.instruction.steps.some(step => step.instruction === referencedId))
            parentsByReferencedId.get(referencedId)?.add(parentId);
        }
      }

      return parentsByReferencedId;
    });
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

      const cascadingUpdatedAt = nextCascadingTimestampAfterReferences(
        parent.cascadingUpdatedAt,
        childTimestamps,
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
