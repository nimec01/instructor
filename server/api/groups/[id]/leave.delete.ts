import { and, eq } from 'drizzle-orm';
import { sharingGroupMembersTable } from '../../../db/schema';
import {
  getSharingGroupAccess,
  requireSharingGroupContext,
} from '../../../utils/sharing-groups';

export default defineEventHandler(async (event) => {
  const context = await requireSharingGroupContext(event);
  const access = await getSharingGroupAccess(context, getRouterParam(event, 'id') ?? '');

  if (access.isOwner) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Transfer Group ownership or delete the Group before leaving.',
    });
  }
  if (!access.memberRole) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Group membership not found.',
    });
  }

  await context.database
    .delete(sharingGroupMembersTable)
    .where(and(
      eq(sharingGroupMembersTable.groupId, access.group.id),
      eq(sharingGroupMembersTable.userId, context.userId),
    ));

  setResponseStatus(event, 204);
  return null;
});
