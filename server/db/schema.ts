import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const instructionsTable = sqliteTable('instructions', {
  id: text('id').primaryKey(),
  yaml: text('yaml').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

export type InstructionRow = typeof instructionsTable.$inferSelect;
