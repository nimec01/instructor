import { eq } from 'drizzle-orm';
import { sharingGroupsTable } from '../../db/schema';
import {
  getSharingGroupAccess,
  readGroupDescription,
  readGroupName,
  requireGroupManager,
  requireSharingGroupContext,
} from '../../utils/sharing-groups';

export default defineEventHandler(async (event) => {
  const context = await requireSharingGroupContext(event);
  const access = await getSharingGroupAccess(context, getRouterParam(event, 'id') ?? '');
  await requireGroupManager(access);

  const body = await readBody<{
    name?: unknown;
    description?: unknown;
    directoryVisible?: unknown;
    joinRequestsEnabled?: unknown;
  }>(event);
  const name = readGroupName(body.name);
  const description = readGroupDescription(body.description);

  if (!name || description === null
    || typeof body.directoryVisible !== 'boolean'
    || typeof body.joinRequestsEnabled !== 'boolean') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid Sharing Group settings.',
    });
  }

  await context.database
    .update(sharingGroupsTable)
    .set({
      name,
      description,
      directoryVisible: body.directoryVisible,
      joinRequestsEnabled: body.joinRequestsEnabled,
      updatedAt: new Date(),
    })
    .where(eq(sharingGroupsTable.id, access.group.id));

  return {
    id: access.group.id,
    name,
    description,
    directoryVisible: body.directoryVisible,
    joinRequestsEnabled: body.joinRequestsEnabled,
  };
});
