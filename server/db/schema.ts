import type { InstructionItem } from '../../app/lib/instruction/schema';
import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const authUserTable = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  username: text('username').notNull(),
  displayUsername: text('display_username'),
  role: text('role').notNull().default('user'),
  banned: integer('banned', { mode: 'boolean' }).notNull().default(false),
  banReason: text('ban_reason'),
  banExpires: integer('ban_expires', { mode: 'timestamp' }),
}, table => [
  uniqueIndex('user_email_unique').on(table.email),
  uniqueIndex('user_username_unique').on(table.username),
]);

export const instructionsTable = sqliteTable('instructions', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type'),
  tags: text('tags', { mode: 'json' }).$type<string[] | null>(),
  tools: text('tools', { mode: 'json' }).$type<InstructionItem[] | null>(),
  ingredients: text('ingredients', { mode: 'json' }).$type<InstructionItem[] | null>(),
  stepCount: integer('step_count').notNull(),
  estimatedDuration: text('estimated_duration'),
  allowReference: integer('allow_reference', { mode: 'boolean' }).notNull().default(false),
  deletedAt: integer('deleted_at', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  cascadingUpdatedAt: integer('cascading_updated_at', { mode: 'timestamp_ms' }).notNull().default(sql`0`),
  ownerId: text('owner_id').references(() => authUserTable.id, { onDelete: 'cascade' }),
}, table => [
  index('instructions_owner_id_idx').on(table.ownerId),
]);

export const instructionStepsTable = sqliteTable('instruction_steps', {
  instructionId: text('instruction_id').notNull().references(() => instructionsTable.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  stepId: text('step_id'),
  text: text('text').notNull(),
  duration: text('duration'),
  image: text('image'),
  video: text('video'),
  instruction: text('instruction').references(() => instructionsTable.id, { onDelete: 'set null' }),
  syncEnd: integer('sync_end', { mode: 'boolean' }).notNull().default(false),
  group: text('group'),
  optional: integer('optional', { mode: 'boolean' }).notNull().default(false),
}, table => [
  uniqueIndex('instruction_steps_position_unique').on(table.instructionId, table.position),
]);

export const instructionAudienceGrantsTable = sqliteTable('instruction_audience_grants', {
  instructionId: text('instruction_id').notNull().references(() => instructionsTable.id, { onDelete: 'cascade' }),
  audience: text('audience', {
    enum: ['registered-users', 'public'],
  }).notNull(),
  view: integer('view', { mode: 'boolean' }).notNull().default(false),
  edit: integer('edit', { mode: 'boolean' }).notNull().default(false),
  duplicate: integer('duplicate', { mode: 'boolean' }).notNull().default(false),
}, table => [
  uniqueIndex('instruction_audience_grants_instruction_audience_unique').on(table.instructionId, table.audience),
]);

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

export const authSessionTable = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  token: text('token').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => authUserTable.id, { onDelete: 'cascade' }),
  impersonatedBy: text('impersonated_by'),
}, table => [
  uniqueIndex('session_token_unique').on(table.token),
  index('session_user_id_idx').on(table.userId),
]);

export const authAccountTable = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => authUserTable.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp' }),
  refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp' }),
  scope: text('scope'),
  password: text('password'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, table => [
  index('account_user_id_idx').on(table.userId),
]);

export const authVerificationTable = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }),
  updatedAt: integer('updated_at', { mode: 'timestamp' }),
}, table => [
  index('verification_identifier_idx').on(table.identifier),
]);

export const instanceAdminTable = sqliteTable('instance_admin', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
}, table => [
  uniqueIndex('instance_admin_user_id_unique').on(table.userId),
]);

export const authSettingsTable = sqliteTable('auth_settings', {
  id: text('id').primaryKey(),
  selfRegistrationEnabled: integer('self_registration_enabled', { mode: 'boolean' }).notNull().default(false),
  groupCreationPolicy: text('group_creation_policy', {
    enum: ['any-user', 'admins-only'],
  }).notNull().default('any-user'),
});

export const sharingGroupsTable = sqliteTable('sharing_groups', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').notNull().references(() => authUserTable.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  directoryVisible: integer('directory_visible', { mode: 'boolean' }).notNull().default(true),
  joinRequestsEnabled: integer('join_requests_enabled', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, table => [
  index('sharing_groups_owner_id_idx').on(table.ownerId),
]);

export const instructionGroupGrantsTable = sqliteTable('instruction_group_grants', {
  instructionId: text('instruction_id').notNull().references(() => instructionsTable.id, { onDelete: 'cascade' }),
  groupId: text('group_id').notNull().references(() => sharingGroupsTable.id, { onDelete: 'cascade' }),
  view: integer('view', { mode: 'boolean' }).notNull().default(false),
  edit: integer('edit', { mode: 'boolean' }).notNull().default(false),
  duplicate: integer('duplicate', { mode: 'boolean' }).notNull().default(false),
}, table => [
  uniqueIndex('instruction_group_grants_instruction_group_unique').on(table.instructionId, table.groupId),
  index('instruction_group_grants_group_id_idx').on(table.groupId),
]);

export const sharingGroupMembersTable = sqliteTable('sharing_group_members', {
  groupId: text('group_id').notNull().references(() => sharingGroupsTable.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => authUserTable.id, { onDelete: 'cascade' }),
  role: text('role', {
    enum: ['manager', 'member'],
  }).notNull().default('member'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, table => [
  uniqueIndex('sharing_group_members_group_user_unique').on(table.groupId, table.userId),
  index('sharing_group_members_user_id_idx').on(table.userId),
]);

export const sharingGroupJoinRequestsTable = sqliteTable('sharing_group_join_requests', {
  id: text('id').primaryKey(),
  groupId: text('group_id').notNull().references(() => sharingGroupsTable.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => authUserTable.id, { onDelete: 'cascade' }),
  status: text('status', {
    enum: ['pending', 'approved', 'rejected'],
  }).notNull().default('pending'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, table => [
  uniqueIndex('sharing_group_join_requests_group_user_unique').on(table.groupId, table.userId),
  index('sharing_group_join_requests_group_status_idx').on(table.groupId, table.status),
]);

export const databaseSchema = {
  instructions: instructionsTable,
  instructionSteps: instructionStepsTable,
  instructionAudienceGrants: instructionAudienceGrantsTable,
  instructionGroupGrants: instructionGroupGrantsTable,
  mediaAssets: mediaAssetsTable,
  user: authUserTable,
  session: authSessionTable,
  account: authAccountTable,
  verification: authVerificationTable,
  instanceAdmin: instanceAdminTable,
  authSettings: authSettingsTable,
  sharingGroups: sharingGroupsTable,
  sharingGroupMembers: sharingGroupMembersTable,
  sharingGroupJoinRequests: sharingGroupJoinRequestsTable,
};

export type InstructionRow = typeof instructionsTable.$inferSelect;
export type InstructionStepRow = typeof instructionStepsTable.$inferSelect;
export type MediaAssetRow = typeof mediaAssetsTable.$inferSelect;
