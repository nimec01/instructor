import type { InstructionRepository } from '../../app/lib/instruction-store/repository';
import type { InstructionRecord } from '../../app/lib/instruction-store/types';
import type { InstructionDatabase } from './client';
import type { InstructionRow, MediaAssetRow } from './schema';
import { asc, eq, inArray } from 'drizzle-orm';
import { instructionsTable, mediaAssetsTable } from './schema';

export function createDrizzleRepository(database: InstructionDatabase): InstructionRepository {
  return {
    async list(): Promise<InstructionRecord[]> {
      const rows = await database.select().from(instructionsTable).orderBy(asc(instructionsTable.name));

      return rows.map(rowToRecord);
    },

    async getById(id: string): Promise<InstructionRecord | null> {
      const rows = await database.select().from(instructionsTable).where(eq(instructionsTable.id, id)).limit(1);

      const row = rows[0];

      return row
        ? rowToRecord(row)
        : null;
    },

    async create(record: InstructionRecord): Promise<InstructionRecord> {
      await database.insert(instructionsTable).values(recordToRow(record));

      return record;
    },

    async update(record: InstructionRecord): Promise<InstructionRecord | null> {
      const result = await database
        .update(instructionsTable)
        .set({
          yaml: record.yaml,
          name: record.name,
          type: record.type ?? null,
          tags: record.tags ?? null,
          stepCount: record.stepCount,
          estimatedDuration: record.estimatedDuration ?? null,
          updatedAt: toDate(record.updatedAt),
        })
        .where(eq(instructionsTable.id, record.id));

      if (result.rowsAffected === 0) {
        return null;
      }

      return record;
    },

    async saveWithMedia(record: InstructionRecord, options: {
      mode: 'create' | 'update';
      assetIds: string[];
      draftId?: string;
    }) {
      const assetIds = [
        ...new Set(options.assetIds),
      ];

      return database.transaction(async (tx) => {
        const assets = assetIds.length > 0
          ? await tx.select().from(mediaAssetsTable).where(inArray(mediaAssetsTable.id, assetIds))
          : [];

        if (assets.length !== assetIds.length || assets.some(asset => !isUsableForInstruction(asset, record.id, options.draftId))) {
          return {
            ok: false as const,
            code: 'media_invalid' as const,
          };
        }

        if (options.mode === 'create') {
          await tx.insert(instructionsTable).values(recordToRow(record));
        } else {
          const result = await tx
            .update(instructionsTable)
            .set({
              yaml: record.yaml,
              name: record.name,
              type: record.type ?? null,
              tags: record.tags ?? null,
              stepCount: record.stepCount,
              estimatedDuration: record.estimatedDuration ?? null,
              updatedAt: toDate(record.updatedAt),
            })
            .where(eq(instructionsTable.id, record.id));

          if (result.rowsAffected === 0) {
            return {
              ok: false as const,
              code: 'not_found' as const,
            };
          }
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
          record,
          cleanupObjectKeys,
        };
      });
    },

    async delete(id: string): Promise<boolean> {
      const result = await database.delete(instructionsTable).where(eq(instructionsTable.id, id));

      return result.rowsAffected > 0;
    },

    async deleteWithMedia(id: string) {
      return database.transaction(async (tx) => {
        const assets = await tx
          .select()
          .from(mediaAssetsTable)
          .where(eq(mediaAssetsTable.instructionId, id));
        const result = await tx.delete(instructionsTable).where(eq(instructionsTable.id, id));

        if (result.rowsAffected === 0) {
          return { deleted: false, objectKeys: [] };
        }

        if (assets.length > 0) {
          await tx
            .update(mediaAssetsTable)
            .set({
              instructionId: null,
              status: 'deleting',
              updatedAt: new Date(),
            })
            .where(inArray(mediaAssetsTable.id, assets.map(asset => asset.id)));
        }

        return {
          deleted: true,
          objectKeys: assets.map(asset => asset.objectKey),
        };
      });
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

function rowToRecord(row: InstructionRow): InstructionRecord {
  return {
    id: row.id,
    ownerId: row.ownerId,
    yaml: row.yaml,
    name: row.name,
    type: row.type,
    tags: row.tags,
    stepCount: row.stepCount,
    estimatedDuration: row.estimatedDuration,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function recordToRow(record: InstructionRecord): InstructionRow {
  return {
    id: record.id,
    ownerId: record.ownerId ?? null,
    yaml: record.yaml,
    name: record.name,
    type: record.type ?? null,
    tags: record.tags ?? null,
    stepCount: record.stepCount,
    estimatedDuration: record.estimatedDuration ?? null,
    createdAt: toDate(record.createdAt),
    updatedAt: toDate(record.updatedAt),
  };
}

function toDate(value: Date | string): Date {
  return typeof value === 'string'
    ? new Date(value)
    : value;
}
