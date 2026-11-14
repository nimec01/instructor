import type { InstructionRepository } from '../../app/lib/instruction-store/repository';
import type { InstructionRecord } from '../../app/lib/instruction-store/types';
import type { Instruction, Step } from '../../app/lib/instruction/schema';
import type { InstructionDatabase } from './client';
import type { InstructionRow, InstructionStepRow, MediaAssetRow } from './schema';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { createCascadingTimestampPropagationPlan } from '../../app/lib/instruction-store/ancestor-propagation';
import { latestCascadingTimestamp, nextCascadingTimestamp, nextCascadingTimestampAfterReferences } from '../../app/lib/instruction-store/cascading-timestamp';
import { DurationString, InstructionYamlSchema, MediaAssetIdSchema } from '../../app/lib/instruction/schema';
import { serializeInstruction } from '../../app/lib/instruction/yaml';
import { instructionStepsToRows } from './instruction-step-rows';
import {
  instructionAudienceGrantsTable,
  instructionGroupGrantsTable,
  instructionsTable,
  instructionStepsTable,
  mediaAssetsTable,
} from './schema';

type InstructionTransaction = Parameters<Parameters<InstructionDatabase['transaction']>[0]>[0];

let instructionWriteQueue: Promise<void> = Promise.resolve();

function serializeInstructionWrite<T>(operation: () => Promise<T>): Promise<T> {
  const result = instructionWriteQueue.then(operation);
  instructionWriteQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

export function createDrizzleRepository(database: InstructionDatabase): InstructionRepository {
  async function updateCascadingAncestors(
    tx: InstructionTransaction,
    changedId: string,
    timestamp: Date,
  ): Promise<void> {
    const plan = await createCascadingTimestampPropagationPlan(changedId, async (referencedIds) => {
      const references = await tx
        .select({
          parentId: instructionStepsTable.instructionId,
          referencedId: instructionStepsTable.instruction,
        })
        .from(instructionStepsTable)
        .where(inArray(instructionStepsTable.instruction, [...referencedIds]));
      const parentsByReferencedId = new Map<string, Set<string>>();
      for (const referencedId of referencedIds)
        parentsByReferencedId.set(referencedId, new Set());

      for (const reference of references) {
        if (!reference.referencedId)
          continue;
        parentsByReferencedId.get(reference.referencedId)?.add(reference.parentId);
      }

      return parentsByReferencedId;
    });
    const parentIds = plan.orderedIds.slice(1);
    const parentRows = parentIds.length > 0
      ? await tx
          .select({
            id: instructionsTable.id,
            cascadingUpdatedAt: instructionsTable.cascadingUpdatedAt,
          })
          .from(instructionsTable)
          .where(inArray(instructionsTable.id, parentIds))
      : [];
    const parentById = new Map(parentRows.map(parent => [parent.id, parent]));
    const timestampById = new Map([
      [
        changedId,
        timestamp.getTime(),
      ],
    ]);
    for (const parentId of parentIds) {
      const parent = parentById.get(parentId);
      const childTimestamps = [
        ...(plan.referencedIdsByParentId.get(parentId) ?? []),
      ]
        .map(id => timestampById.get(id))
        .filter((childTimestamp): childTimestamp is number => childTimestamp !== undefined);
      if (!parent || childTimestamps.length === 0)
        throw new Error(`Unable to propagate cascading timestamp to instruction ${parentId}`);

      const cascadingUpdatedAt = nextCascadingTimestampAfterReferences(
        parent.cascadingUpdatedAt,
        childTimestamps,
      );
      await tx
        .update(instructionsTable)
        .set({ cascadingUpdatedAt })
        .where(eq(instructionsTable.id, parent.id));
      timestampById.set(parent.id, cascadingUpdatedAt.getTime());
    }
  }

  async function updateInstructionRecord(
    tx: InstructionTransaction,
    record: InstructionRecord,
  ): Promise<InstructionRecord | null> {
    const currentRows = await tx
      .select({ cascadingUpdatedAt: instructionsTable.cascadingUpdatedAt })
      .from(instructionsTable)
      .where(and(
        eq(instructionsTable.id, record.id),
        isNull(instructionsTable.deletedAt),
      ))
      .limit(1);
    const current = currentRows[0];
    if (!current)
      return null;

    const recordWithReferenceTimestamps = await includeReferenceTimestamps(tx, record);
    const updatedRecord = {
      ...recordWithReferenceTimestamps,
      cascadingUpdatedAt: nextCascadingTimestamp(
        current.cascadingUpdatedAt,
        recordWithReferenceTimestamps.cascadingUpdatedAt,
      ),
    };
    const result = await tx
      .update(instructionsTable)
      .set(recordToUpdate(updatedRecord))
      .where(and(
        eq(instructionsTable.id, record.id),
        isNull(instructionsTable.deletedAt),
      ));

    if (result.rowsAffected === 0)
      return null;

    await tx.delete(instructionStepsTable).where(eq(instructionStepsTable.instructionId, record.id));
    await tx.insert(instructionStepsTable).values(instructionStepsToRows(record.id, record.instruction.steps));
    await updateCascadingAncestors(tx, record.id, updatedRecord.cascadingUpdatedAt);
    return updatedRecord;
  }

  async function includeReferenceTimestamps(
    tx: InstructionTransaction,
    record: InstructionRecord,
  ): Promise<InstructionRecord> {
    const referencedIds = [
      ...new Set(record.instruction.steps
        .map(step => step.instruction)
        .filter((id): id is string => Boolean(id))),
    ];
    if (referencedIds.length === 0)
      return record;

    const referencedRows = await tx
      .select({ cascadingUpdatedAt: instructionsTable.cascadingUpdatedAt })
      .from(instructionsTable)
      .where(inArray(instructionsTable.id, referencedIds));
    return {
      ...record,
      cascadingUpdatedAt: latestCascadingTimestamp(
        record.cascadingUpdatedAt,
        referencedRows.map(row => row.cascadingUpdatedAt),
      ),
    };
  }

  async function getActiveRecord(id: string): Promise<InstructionRecord | null> {
    const rows = await database.select().from(instructionsTable).where(eq(instructionsTable.id, id)).limit(1);
    const row = rows[0];

    if (!row || row.deletedAt)
      return null;

    const stepRows = await database
      .select()
      .from(instructionStepsTable)
      .where(eq(instructionStepsTable.instructionId, id))
      .orderBy(asc(instructionStepsTable.position));

    return rowToRecord(row, stepRows);
  }

  async function deleteWithMedia(id: string) {
    return serializeInstructionWrite(() => database.transaction(async (tx) => {
      const instructionRows = await tx
        .select()
        .from(instructionsTable)
        .where(eq(instructionsTable.id, id))
        .limit(1);
      const instructionRow = instructionRows[0];
      if (!instructionRow || instructionRow.deletedAt)
        return { deleted: false, objectKeys: [] };

      const assets = await tx
        .select()
        .from(mediaAssetsTable)
        .where(eq(mediaAssetsTable.instructionId, id));
      const references = await tx
        .select({ instructionId: instructionStepsTable.instructionId })
        .from(instructionStepsTable)
        .where(eq(instructionStepsTable.instruction, id))
        .limit(1);

      const now = new Date();
      let deleted = true;
      if (references.length > 0) {
        await tx
          .update(instructionsTable)
          .set({
            ownerId: null,
            name: 'Deleted instruction',
            type: null,
            tags: null,
            tools: null,
            ingredients: null,
            stepCount: 0,
            estimatedDuration: null,
            allowReference: false,
            deletedAt: now,
            updatedAt: now,
            cascadingUpdatedAt: nextCascadingTimestamp(instructionRow.cascadingUpdatedAt, now),
          })
          .where(eq(instructionsTable.id, id));
        await tx.delete(instructionStepsTable).where(eq(instructionStepsTable.instructionId, id));
        await tx.delete(instructionAudienceGrantsTable).where(eq(instructionAudienceGrantsTable.instructionId, id));
        await tx.delete(instructionGroupGrantsTable).where(eq(instructionGroupGrantsTable.instructionId, id));
        await updateCascadingAncestors(
          tx,
          id,
          nextCascadingTimestamp(instructionRow.cascadingUpdatedAt, now),
        );
      } else {
        const result = await tx.delete(instructionsTable).where(eq(instructionsTable.id, id));
        deleted = result.rowsAffected > 0;
      }

      if (!deleted) {
        return { deleted: false, objectKeys: [] };
      }

      if (assets.length > 0) {
        await tx
          .update(mediaAssetsTable)
          .set({
            instructionId: null,
            status: 'deleting',
            updatedAt: now,
          })
          .where(inArray(mediaAssetsTable.id, assets.map(asset => asset.id)));
      }

      return {
        deleted: true,
        objectKeys: assets.map(asset => asset.objectKey),
      };
    }));
  }

  return {
    async list(): Promise<InstructionRecord[]> {
      const rows = await database
        .select()
        .from(instructionsTable)
        .where(isNull(instructionsTable.deletedAt))
        .orderBy(asc(instructionsTable.name));
      const stepRows = rows.length > 0
        ? await database
            .select()
            .from(instructionStepsTable)
            .where(inArray(instructionStepsTable.instructionId, rows.map(row => row.id)))
            .orderBy(asc(instructionStepsTable.position))
        : [];
      const stepsByInstruction = groupSteps(stepRows);

      return rows.map(row => rowToRecord(row, stepsByInstruction.get(row.id) ?? []));
    },

    async getById(id: string): Promise<InstructionRecord | null> {
      return getActiveRecord(id);
    },

    async getByIdForReference(id: string) {
      const rows = await database.select().from(instructionsTable).where(eq(instructionsTable.id, id)).limit(1);
      const row = rows[0];
      if (!row)
        return { status: 'not_found' as const };
      if (row.deletedAt)
        return { status: 'deleted' as const };

      const record = await getActiveRecord(id);
      if (!record)
        return { status: 'not_found' as const };
      if (!record.allowReference)
        return { status: 'forbidden' as const };
      return { status: 'allowed' as const, record };
    },

    async hasReferences(id: string): Promise<boolean> {
      const rows = await database
        .select({ id: instructionStepsTable.instructionId })
        .from(instructionStepsTable)
        .where(eq(instructionStepsTable.instruction, id))
        .limit(1);
      return rows.length > 0;
    },

    async create(record: InstructionRecord): Promise<InstructionRecord> {
      await database.transaction(async (tx) => {
        await tx.insert(instructionsTable).values(recordToRow(record));
        await tx.insert(instructionStepsTable).values(instructionStepsToRows(record.id, record.instruction.steps));
      });

      return record;
    },

    async update(record: InstructionRecord): Promise<InstructionRecord | null> {
      return serializeInstructionWrite(() => database.transaction(tx => updateInstructionRecord(tx, record)));
    },

    async saveWithMedia(record: InstructionRecord, options: {
      mode: 'create' | 'update';
      assetIds: string[];
      draftId?: string;
    }) {
      const assetIds = [
        ...new Set(options.assetIds),
      ];

      return serializeInstructionWrite(() => database.transaction(async (tx) => {
        const assets = assetIds.length > 0
          ? await tx.select().from(mediaAssetsTable).where(inArray(mediaAssetsTable.id, assetIds))
          : [];

        if (assets.length !== assetIds.length || assets.some(asset => !isUsableForInstruction(asset, record.id, options.draftId))) {
          return {
            ok: false as const,
            code: 'media_invalid' as const,
          };
        }

        const pendingReferences = record.instruction.steps
          .map(step => step.instruction)
          .filter((id): id is string => Boolean(id));
        const visitedReferences = new Set([record.id]);
        while (pendingReferences.length > 0) {
          if (pendingReferences.includes(record.id)) {
            return {
              ok: false as const,
              code: 'cyclic_reference' as const,
            };
          }

          const batch = [
            ...new Set(pendingReferences.splice(0, 500)),
          ]
            .filter(id => !visitedReferences.has(id));
          if (batch.length === 0)
            continue;
          batch.forEach(id => visitedReferences.add(id));

          const nestedRows = await tx
            .select({ instruction: instructionStepsTable.instruction })
            .from(instructionStepsTable)
            .where(inArray(instructionStepsTable.instructionId, batch));
          pendingReferences.push(...nestedRows
            .map(row => row.instruction)
            .filter((id): id is string => Boolean(id)));
        }

        let savedRecord = record;
        if (options.mode === 'create') {
          savedRecord = await includeReferenceTimestamps(tx, record);
          await tx.insert(instructionsTable).values(recordToRow(savedRecord));
          await tx.insert(instructionStepsTable).values(instructionStepsToRows(record.id, record.instruction.steps));
        } else {
          const updatedRecord = await updateInstructionRecord(tx, record);
          if (!updatedRecord) {
            return {
              ok: false as const,
              code: 'not_found' as const,
            };
          }
          savedRecord = updatedRecord;
        }

        const stagedIds = assets
          .filter(asset => asset.instructionId === null)
          .map(asset => asset.id);
        if (stagedIds.length > 0) {
          await tx
            .update(mediaAssetsTable)
            .set({
              instructionId: record.id,
              draftId: null,
              targetInstructionId: null,
              updatedAt: toDate(record.updatedAt),
            })
            .where(inArray(mediaAssetsTable.id, stagedIds));
        }

        const cleanupObjectKeys: string[] = [];
        if (options.mode === 'update') {
          const oldAssets = await tx
            .select()
            .from(mediaAssetsTable)
            .where(eq(mediaAssetsTable.instructionId, record.id));
          const removed = oldAssets.filter(asset => !assetIds.includes(asset.id) && asset.status !== 'deleting');

          for (const asset of removed) {
            cleanupObjectKeys.push(asset.objectKey);
            await tx
              .update(mediaAssetsTable)
              .set({
                status: 'deleting',
                updatedAt: toDate(record.updatedAt),
              })
              .where(eq(mediaAssetsTable.id, asset.id));
          }
        }

        return {
          ok: true as const,
          record: savedRecord,
          cleanupObjectKeys,
        };
      }));
    },

    async delete(id: string): Promise<boolean> {
      return (await deleteWithMedia(id)).deleted;
    },

    async deleteWithMedia(id: string) {
      return deleteWithMedia(id);
    },
  };
}

function isUsableForInstruction(asset: MediaAssetRow, instructionId: string, draftId?: string): boolean {
  if (asset.status !== 'ready')
    return false;
  if (asset.instructionId === instructionId)
    return true;
  return asset.instructionId === null
    && Boolean(draftId)
    && asset.draftId === draftId
    && (asset.targetInstructionId === null || asset.targetInstructionId === instructionId);
}

function rowToRecord(row: InstructionRow, stepRows: InstructionStepRow[]): InstructionRecord {
  const instruction = instructionFromRows(row, stepRows);

  return {
    id: row.id,
    ownerId: row.ownerId,
    instruction,
    yaml: serializeInstruction(instruction),
    name: row.name,
    type: row.type,
    tags: row.tags,
    stepCount: row.stepCount,
    estimatedDuration: row.estimatedDuration,
    allowReference: row.allowReference,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    cascadingUpdatedAt: row.cascadingUpdatedAt,
  };
}

function recordToRow(record: InstructionRecord): InstructionRow {
  return {
    id: record.id,
    ownerId: record.ownerId ?? null,
    name: record.name,
    type: record.type ?? null,
    tags: record.tags ?? null,
    tools: record.instruction.tools ?? null,
    ingredients: 'ingredients' in record.instruction
      ? record.instruction.ingredients
      : null,
    stepCount: record.stepCount,
    estimatedDuration: record.estimatedDuration ?? null,
    allowReference: record.allowReference ?? false,
    deletedAt: null,
    createdAt: toDate(record.createdAt),
    updatedAt: toDate(record.updatedAt),
    cascadingUpdatedAt: toDate(record.cascadingUpdatedAt),
  };
}

function recordToUpdate(record: InstructionRecord) {
  return {
    name: record.name,
    type: record.type ?? null,
    tags: record.tags ?? null,
    tools: record.instruction.tools ?? null,
    ingredients: 'ingredients' in record.instruction
      ? record.instruction.ingredients
      : null,
    stepCount: record.stepCount,
    estimatedDuration: record.estimatedDuration ?? null,
    allowReference: record.allowReference ?? false,
    updatedAt: toDate(record.updatedAt),
    cascadingUpdatedAt: toDate(record.cascadingUpdatedAt),
  };
}

function groupSteps(rows: InstructionStepRow[]): Map<string, InstructionStepRow[]> {
  const grouped = new Map<string, InstructionStepRow[]>();
  for (const row of rows) {
    const steps = grouped.get(row.instructionId) ?? [];
    steps.push(row);
    grouped.set(row.instructionId, steps);
  }
  return grouped;
}

function instructionFromRows(row: InstructionRow, stepRows: InstructionStepRow[]): Instruction {
  const rawInstruction = {
    name: row.name,
    ...(row.type
      ? { type: row.type }
      : {}),
    ...(row.tags
      ? { tags: row.tags }
      : {}),
    ...(row.tools
      ? { tools: row.tools }
      : {}),
    ...(row.estimatedDuration
      ? { estimated_duration: row.estimatedDuration }
      : {}),
    steps: stepRows.map(step => stepFromRow(step)),
    ...(row.type === 'recipe' && row.ingredients
      ? { ingredients: row.ingredients }
      : {}),
  };

  return InstructionYamlSchema.parse(rawInstruction);
}

function stepFromRow(row: InstructionStepRow): Step {
  return {
    ...(row.stepId !== null
      ? { id: row.stepId }
      : {}),
    text: row.text,
    ...(row.duration !== null
      ? {
          duration: DurationString.parse(row.duration),
        }
      : {}),
    ...(row.image !== null
      ? {
          image: MediaAssetIdSchema.parse(row.image),
        }
      : {}),
    ...(row.video !== null
      ? {
          video: MediaAssetIdSchema.parse(row.video),
        }
      : {}),
    ...(row.instruction !== null
      ? { instruction: row.instruction }
      : {}),
    ...(row.syncEnd
      ? { sync_end: true }
      : {}),
    ...(row.group !== null
      ? { group: row.group }
      : {}),
    ...(row.optional
      ? { optional: true }
      : {}),
  };
}

function toDate(value: Date | string): Date {
  return typeof value === 'string'
    ? new Date(value)
    : value;
}
