import { and, eq } from 'drizzle-orm';
import {
  authUserTable,
  sharingGroupMembersTable,
} from '../../../db/schema';
import {
  getSharingGroupAccess,
  readUsername,
  requireGroupManager,
  requireSharingGroupContext,
} from '../../../utils/sharing-groups';

export default defineEventHandler(async (event) => {
  const context = await requireSharingGroupContext(event);
  const access = await getSharingGroupAccess(context, getRouterParam(event, 'id') ?? '');
  await requireGroupManager(access);

  const body = await readBody<{ username?: unknown }>(event);
  const username = readUsername(body.username);
  if (!username) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Enter a valid username.',
    });
  }

  const [user] = await context.database
    .select({
      id: authUserTable.id,
      username: authUserTable.username,
      name: authUserTable.name,
    })
    .from(authUserTable)
    .where(eq(authUserTable.username, username))
    .limit(1);
  if (!user) {
    throw createError({
      statusCode: 404,
      statusMessage: 'User not found.',
    });
  }

  const [membership] = await context.database
    .select({ userId: sharingGroupMembersTable.userId })
    .from(sharingGroupMembersTable)
    .where(and(
      eq(sharingGroupMembersTable.groupId, access.group.id),
      eq(sharingGroupMembersTable.userId, user.id),
    ))
    .limit(1);
  if (membership) {
    throw createError({
      statusCode: 409,
      statusMessage: 'User is already a Group member.',
    });
  }

  await context.database.insert(sharingGroupMembersTable).values({
    groupId: access.group.id,
    userId: user.id,
    role: 'member',
    createdAt: new Date(),
  });

  setResponseStatus(event, 201);
  return {
    userId: user.id,
    username: user.username,
    name: user.name,
    role: 'member',
  };
});
