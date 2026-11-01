import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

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

export const mediaAssetsTable = sqliteTable('media_assets', {
  id: text('id').primaryKey(),
  instructionId: text('instruction_id'),
  draftId: text('draft_id'),
  targetInstructionId: text('target_instruction_id'),
  objectKey: text('object_key').notNull(),
  originalFilename: text('original_filename').notNull(),
  contentType: text('content_type').notNull(),
  size: integer('size').notNull(),
  status: text('status', {
    enum: ['pending', 'ready', 'deleting'],
  }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, table => [
  uniqueIndex('media_assets_object_key_unique').on(table.objectKey),
  index('media_assets_instruction_id_idx').on(table.instructionId),
  index('media_assets_cleanup_idx').on(table.status, table.createdAt),
]);

export type InstructionRow = typeof instructionsTable.$inferSelect;
export type MediaAssetRow = typeof mediaAssetsTable.$inferSelect;
