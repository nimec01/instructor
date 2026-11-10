import { and, eq } from 'drizzle-orm';
import { sharingGroupJoinRequestsTable, sharingGroupMembersTable } from '../../../../db/schema';
import {
  getSharingGroupAccess,
  requireGroupManager,
  requireSharingGroupContext,
} from '../../../../utils/sharing-groups';

export default defineEventHandler(async (event) => {
  const context = await requireSharingGroupContext(event);
  const access = await getSharingGroupAccess(context, getRouterParam(event, 'id') ?? '');
  await requireGroupManager(access);

  const requestId = getRouterParam(event, 'requestId') ?? '';
  const body = await readBody<{ decision?: unknown }>(event);
  if (body.decision !== 'approve' && body.decision !== 'reject') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Choose approve or reject.',
    });
  }

  const [joinRequest] = await context.database
    .select()
    .from(sharingGroupJoinRequestsTable)
    .where(and(
      eq(sharingGroupJoinRequestsTable.id, requestId),
      eq(sharingGroupJoinRequestsTable.groupId, access.group.id),
      eq(sharingGroupJoinRequestsTable.status, 'pending'),
    ))
    .limit(1);
  if (!joinRequest) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Pending join request not found.',
    });
  }

  const status = body.decision === 'approve'
    ? 'approved'
    : 'rejected';
  await context.database.transaction(async (transaction) => {
    if (status === 'approved') {
      await transaction.insert(sharingGroupMembersTable).values({
        groupId: access.group.id,
        userId: joinRequest.userId,
        role: 'member',
        createdAt: new Date(),
      }).onConflictDoNothing();
    }

    await transaction
      .update(sharingGroupJoinRequestsTable)
      .set({
        status,
        updatedAt: new Date(),
      })
      .where(eq(sharingGroupJoinRequestsTable.id, joinRequest.id));
  });

  return { status };
});
