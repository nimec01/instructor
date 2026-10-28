import type { InstructionRepository } from '../../app/lib/instruction-store/repository';
import type { InstructionRecord } from '../../app/lib/instruction-store/types';
import type { InstructionDatabase } from './client';
import type { InstructionRow } from './schema';
import { asc, eq } from 'drizzle-orm';
import { instructionsTable } from './schema';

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

    async delete(id: string): Promise<boolean> {
      const result = await database.delete(instructionsTable).where(eq(instructionsTable.id, id));

      return result.rowsAffected > 0;
    },
  };
}

function rowToRecord(row: InstructionRow): InstructionRecord {
  return {
    id: row.id,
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
