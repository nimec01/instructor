import { and, eq } from 'drizzle-orm';
import { sharingGroupMembersTable } from '../../../../db/schema';
import {
  getSharingGroupAccess,
  readGroupMemberRole,
  requireGroupOwner,
  requireSharingGroupContext,
} from '../../../../utils/sharing-groups';

export default defineEventHandler(async (event) => {
  const context = await requireSharingGroupContext(event);
  const access = await getSharingGroupAccess(context, getRouterParam(event, 'id') ?? '');
  await requireGroupOwner(access);

  const userId = getRouterParam(event, 'userId') ?? '';
  if (userId === access.group.ownerId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'The Group Owner role cannot be changed.',
    });
  }

  const body = await readBody<{ role?: unknown }>(event);
  const role = readGroupMemberRole(body.role);
  if (!role) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Choose Manager or Member.',
    });
  }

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
      statusMessage: 'Group member not found.',
    });
  }

  await context.database
    .update(sharingGroupMembersTable)
    .set({ role })
    .where(and(
      eq(sharingGroupMembersTable.groupId, access.group.id),
      eq(sharingGroupMembersTable.userId, userId),
    ));

  return { userId, role };
});
