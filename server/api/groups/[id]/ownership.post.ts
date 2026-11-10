import { and, eq } from 'drizzle-orm';
import { sharingGroupMembersTable, sharingGroupsTable } from '../../../db/schema';
import {
  getSharingGroupAccess,
  requireGroupOwner,
  requireSharingGroupContext,
} from '../../../utils/sharing-groups';

export default defineEventHandler(async (event) => {
  const context = await requireSharingGroupContext(event);
  const access = await getSharingGroupAccess(context, getRouterParam(event, 'id') ?? '');
  await requireGroupOwner(access);

  const body = await readBody<{ userId?: unknown }>(event);
  if (typeof body.userId !== 'string' || body.userId === access.group.ownerId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Choose another Group member as the new Owner.',
    });
  }
  const userId = body.userId;

  const [membership] = await context.database
    .select({ userId: sharingGroupMembersTable.userId })
    .from(sharingGroupMembersTable)
    .where(and(
      eq(sharingGroupMembersTable.groupId, access.group.id),
      eq(sharingGroupMembersTable.userId, userId),
    ))
    .limit(1);
  if (!membership) {
    throw createError({
      statusCode: 404,
      statusMessage: 'New Owner must already be a Group member.',
    });
  }

  await context.database.transaction(async (transaction) => {
    await transaction
      .update(sharingGroupMembersTable)
      .set({ role: 'manager' })
      .where(and(
        eq(sharingGroupMembersTable.groupId, access.group.id),
        eq(sharingGroupMembersTable.userId, userId),
      ));
    await transaction
      .update(sharingGroupsTable)
      .set({
        ownerId: userId,
        updatedAt: new Date(),
      })
      .where(eq(sharingGroupsTable.id, access.group.id));
  });

  return { ownerId: userId };
});
