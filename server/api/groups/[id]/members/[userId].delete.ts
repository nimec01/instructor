import { and, eq } from 'drizzle-orm';
import { sharingGroupMembersTable } from '../../../../db/schema';
import {
  getSharingGroupAccess,
  requireGroupManager,
  requireSharingGroupContext,
} from '../../../../utils/sharing-groups';

export default defineEventHandler(async (event) => {
  const context = await requireSharingGroupContext(event);
  const access = await getSharingGroupAccess(context, getRouterParam(event, 'id') ?? '');
  await requireGroupManager(access);

  const userId = getRouterParam(event, 'userId') ?? '';
  if (userId === access.group.ownerId) {
    throw createError({
      statusCode: 403,
      statusMessage: 'The Group Owner cannot be removed.',
    });
  }

  const [membership] = await context.database
    .select({ role: sharingGroupMembersTable.role })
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
  if (membership.role === 'manager' && !access.isOwner) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Only the Group Owner may remove a Manager.',
    });
  }

  await context.database
    .delete(sharingGroupMembersTable)
    .where(and(
      eq(sharingGroupMembersTable.groupId, access.group.id),
      eq(sharingGroupMembersTable.userId, userId),
    ));

  setResponseStatus(event, 204);
  return null;
});
