import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { sharingGroupJoinRequestsTable } from '../../../db/schema';
import {
  getSharingGroupAccess,
  requireSharingGroupContext,
} from '../../../utils/sharing-groups';

export default defineEventHandler(async (event) => {
  const context = await requireSharingGroupContext(event);
  const access = await getSharingGroupAccess(context, getRouterParam(event, 'id') ?? '');

  if (access.memberRole) {
    throw createError({
      statusCode: 409,
      statusMessage: 'You are already a Group member.',
    });
  }
  if (!access.group.joinRequestsEnabled) {
    throw createError({
      statusCode: 403,
      statusMessage: 'This Group is not accepting join requests.',
    });
  }

  const [existingRequest] = await context.database
    .select({ id: sharingGroupJoinRequestsTable.id, status: sharingGroupJoinRequestsTable.status })
    .from(sharingGroupJoinRequestsTable)
    .where(and(
      eq(sharingGroupJoinRequestsTable.groupId, access.group.id),
      eq(sharingGroupJoinRequestsTable.userId, context.userId),
    ))
    .limit(1);

  if (existingRequest?.status === 'pending') {
    throw createError({
      statusCode: 409,
      statusMessage: 'A join request is already pending.',
    });
  }

  const now = new Date();
  if (existingRequest) {
    await context.database
      .update(sharingGroupJoinRequestsTable)
      .set({ status: 'pending', createdAt: now, updatedAt: now })
      .where(eq(sharingGroupJoinRequestsTable.id, existingRequest.id));
  } else {
    await context.database.insert(sharingGroupJoinRequestsTable).values({
      id: randomUUID(),
      groupId: access.group.id,
      userId: context.userId,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });
  }

  setResponseStatus(event, 201);
  return { status: 'pending' };
});
