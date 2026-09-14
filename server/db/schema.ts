import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const instructionsTable = sqliteTable('instructions', {
  id: text('id').primaryKey(),
  yaml: text('yaml').notNull(),
  name: text('name').notNull(),
  type: text('type'),
  tags: text('tags', { mode: 'json' }).$type<string[] | null>(),
  stepCount: integer('step_count').notNull(),
  estimatedDuration: text('estimated_duration'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

export type InstructionRow = typeof instructionsTable.$inferSelect;
