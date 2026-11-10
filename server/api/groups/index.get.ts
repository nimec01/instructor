import { eq } from 'drizzle-orm';
import { sharingGroupMembersTable, sharingGroupsTable } from '../../db/schema';
import { requireSharingGroupContext } from '../../utils/sharing-groups';

export default defineEventHandler(async (event) => {
  const context = await requireSharingGroupContext(event);
  const groups = await context.database.select().from(sharingGroupsTable);
  const memberships = await context.database
    .select({
      groupId: sharingGroupMembersTable.groupId,
      role: sharingGroupMembersTable.role,
    })
    .from(sharingGroupMembersTable)
    .where(eq(sharingGroupMembersTable.userId, context.userId));
  const memberRoles = new Map(memberships.map(membership => [membership.groupId, membership.role]));

  return groups
    .filter(group => group.directoryVisible || group.ownerId === context.userId || memberRoles.has(group.id))
    .map((group) => {
      const isOwner = group.ownerId === context.userId;
      const memberRole = isOwner
        ? 'owner'
        : memberRoles.get(group.id) ?? null;

      return {
        id: group.id,
        name: group.name,
        description: group.description,
        isMember: memberRole !== null,
        memberRole,
        canRequestJoin: memberRole === null && group.joinRequestsEnabled,
      };
    });
});
