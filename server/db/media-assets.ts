import type { InstructionDatabase } from './client';
import type { MediaAssetRow } from './schema';
import { and, eq, inArray, isNull, lt, or } from 'drizzle-orm';
import { mediaAssetsTable } from './schema';

export type NewMediaAsset = Omit<MediaAssetRow, 'createdAt' | 'updatedAt'> & {
  createdAt?: Date;
  updatedAt?: Date;
};

export function createMediaAssetRepository(database: InstructionDatabase) {
  return {
    async create(asset: NewMediaAsset): Promise<MediaAssetRow> {
      const now = new Date();
      const row: MediaAssetRow = {
        ...asset,
        createdAt: asset.createdAt ?? now,
        updatedAt: asset.updatedAt ?? now,
      };
      await database.insert(mediaAssetsTable).values(row);
      return row;
    },

    async createMany(assets: NewMediaAsset[]): Promise<MediaAssetRow[]> {
      const now = new Date();
      const rows = assets.map(asset => ({
        ...asset,
        createdAt: asset.createdAt ?? now,
        updatedAt: asset.updatedAt ?? now,
      }));
      if (rows.length > 0)
        await database.insert(mediaAssetsTable).values(rows);
      return rows;
    },

    async getById(id: string): Promise<MediaAssetRow | null> {
      const rows = await database.select().from(mediaAssetsTable).where(eq(mediaAssetsTable.id, id)).limit(1);
      return rows[0] ?? null;
    },

    async getByIds(ids: string[]): Promise<MediaAssetRow[]> {
      if (ids.length === 0)
        return [];
      return database.select().from(mediaAssetsTable).where(inArray(mediaAssetsTable.id, ids));
    },

    async markReady(id: string, contentType: string, size: number, now = new Date()): Promise<boolean> {
      const result = await database
        .update(mediaAssetsTable)
        .set({
          contentType,
          size,
          status: 'ready',
          updatedAt: now,
        })
        .where(and(eq(mediaAssetsTable.id, id), eq(mediaAssetsTable.status, 'pending')));
      return result.rowsAffected > 0;
    },

    async listForCleanup(cutoff: Date): Promise<MediaAssetRow[]> {
      return database
        .select()
        .from(mediaAssetsTable)
        .where(or(
          eq(mediaAssetsTable.status, 'deleting'),
          and(
            lt(mediaAssetsTable.createdAt, cutoff),
            isNull(mediaAssetsTable.instructionId),
          ),
        ));
    },

    async markDeleting(id: string, now = new Date()): Promise<void> {
      await database
        .update(mediaAssetsTable)
        .set({ status: 'deleting', updatedAt: now })
        .where(eq(mediaAssetsTable.id, id));
    },

    async deleteById(id: string): Promise<void> {
      await database.delete(mediaAssetsTable).where(eq(mediaAssetsTable.id, id));
    },

    async deleteByObjectKey(objectKey: string): Promise<void> {
      await database.delete(mediaAssetsTable).where(eq(mediaAssetsTable.objectKey, objectKey));
    },
  };
}

export type MediaAssetRepository = ReturnType<typeof createMediaAssetRepository>;
