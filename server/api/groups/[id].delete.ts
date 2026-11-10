import { eq } from 'drizzle-orm';
import { sharingGroupsTable } from '../../db/schema';
import {
  getSharingGroupAccess,
  requireGroupOwner,
  requireSharingGroupContext,
} from '../../utils/sharing-groups';

export default defineEventHandler(async (event) => {
  const context = await requireSharingGroupContext(event);
  const access = await getSharingGroupAccess(context, getRouterParam(event, 'id') ?? '');
  await requireGroupOwner(access);
  await context.database
    .delete(sharingGroupsTable)
    .where(eq(sharingGroupsTable.id, access.group.id));

  setResponseStatus(event, 204);
  return null;
});
