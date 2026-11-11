import type { H3Event } from 'h3';
import type { ReadyDatabase } from '../db/client';
import { randomUUID } from 'node:crypto';
import { and, asc, eq } from 'drizzle-orm';
import {
  authSettingsTable,
  authUserTable,
  instructionGroupGrantsTable,
  instructionsTable,
  sharingGroupJoinRequestsTable,
  sharingGroupMembersTable,
  sharingGroupsTable,
} from '../db/schema';
import { getRequestUserId, getSharedDatabase } from './repository';

type GroupCreationPolicy = 'any-user' | 'admins-only';
type GroupMemberRole = 'manager' | 'member';

export interface SharingGroupContext {
  database: ReadyDatabase['database'];
  userId: string;
  userRole: string;
}

export interface SharingGroupAccess extends SharingGroupContext {
  group: typeof sharingGroupsTable.$inferSelect;
  isOwner: boolean;
  isManager: boolean;
  memberRole: GroupMemberRole | 'owner' | null;
}

export async function requireSharingGroupContext(event: H3Event): Promise<SharingGroupContext> {
  if (!useRuntimeConfig(event).auth.enabled) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Sharing Groups require account authentication.',
    });
  }

  const userId = await getRequestUserId(event);
  if (!userId) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Authentication required.',
    });
  }

  const { database } = await getSharedDatabase();
  const [user] = await database
    .select({
      id: authUserTable.id,
      role: authUserTable.role,
    })
    .from(authUserTable)
    .where(eq(authUserTable.id, userId))
    .limit(1);

  if (!user) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Authentication required.',
    });
  }

  return {
    database,
    userId: user.id,
    userRole: user.role,
  };
}

export async function getSharingGroupAccess(
  context: SharingGroupContext,
  groupId: string,
): Promise<SharingGroupAccess> {
  const [group] = await context.database
    .select()
    .from(sharingGroupsTable)
    .where(eq(sharingGroupsTable.id, groupId))
    .limit(1);

  if (!group) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Sharing Group not found.',
    });
  }

  const [membership] = await context.database
    .select({ role: sharingGroupMembersTable.role })
    .from(sharingGroupMembersTable)
    .where(and(
      eq(sharingGroupMembersTable.groupId, groupId),
      eq(sharingGroupMembersTable.userId, context.userId),
    ))
    .limit(1);

  const isOwner = group.ownerId === context.userId;
  const memberRole = isOwner
    ? 'owner'
    : membership?.role ?? null;

  return {
    ...context,
    group,
    isOwner,
    isManager: isOwner || membership?.role === 'manager',
    memberRole,
  };
}

export async function requireGroupManager(access: SharingGroupAccess): Promise<void> {
  if (!access.isManager) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Sharing Group Manager access required.',
    });
  }
}

export async function requireGroupOwner(access: SharingGroupAccess): Promise<void> {
  if (!access.isOwner) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Sharing Group Owner access required.',
    });
  }
}

export async function readGroupCreationPolicy(
  database: SharingGroupContext['database'],
): Promise<GroupCreationPolicy> {
  const [settings] = await database
    .select({ groupCreationPolicy: authSettingsTable.groupCreationPolicy })
    .from(authSettingsTable)
    .where(eq(authSettingsTable.id, 'instance'))
    .limit(1);

  return settings?.groupCreationPolicy ?? 'any-user';
}

export async function createSharingGroup(
  context: SharingGroupContext,
  data: {
    name: string;
    description: string;
  },
) {
  const policy = await readGroupCreationPolicy(context.database);
  if (policy === 'admins-only' && context.userRole !== 'admin') {
    throw createError({
      statusCode: 403,
      statusMessage: 'Only instance administrators may create Sharing Groups.',
    });
  }

  const id = randomUUID();
  const now = new Date();
  await context.database.transaction(async (transaction) => {
    await transaction.insert(sharingGroupsTable).values({
      id,
      ownerId: context.userId,
      name: data.name,
      description: data.description,
      createdAt: now,
      updatedAt: now,
    });
    await transaction.insert(sharingGroupMembersTable).values({
      groupId: id,
      userId: context.userId,
      role: 'manager',
      createdAt: now,
    });
  });

  return context.database
    .select()
    .from(sharingGroupsTable)
    .where(eq(sharingGroupsTable.id, id))
    .then(rows => rows[0]);
}

export async function getSharingGroupDetails(
  context: SharingGroupContext,
  access: SharingGroupAccess,
) {
  const isMember = access.memberRole !== null;
  if (!isMember && !access.group.directoryVisible && !access.group.joinRequestsEnabled) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Sharing Group not found.',
    });
  }

  const [joinRequest] = isMember
    ? []
    : await context.database
        .select({ status: sharingGroupJoinRequestsTable.status })
        .from(sharingGroupJoinRequestsTable)
        .where(and(
          eq(sharingGroupJoinRequestsTable.groupId, access.group.id),
          eq(sharingGroupJoinRequestsTable.userId, context.userId),
        ))
        .limit(1);

  const basicDetails = {
    id: access.group.id,
    name: access.group.name,
    description: access.group.description,
    isMember,
    memberRole: access.memberRole,
    canRequestJoin: !isMember && access.group.joinRequestsEnabled,
    requestStatus: joinRequest?.status ?? null,
  };

  if (!isMember)
    return basicDetails;

  const members = await context.database
    .select({
      userId: sharingGroupMembersTable.userId,
      username: authUserTable.username,
      name: authUserTable.name,
      role: sharingGroupMembersTable.role,
    })
    .from(sharingGroupMembersTable)
    .innerJoin(authUserTable, eq(sharingGroupMembersTable.userId, authUserTable.id))
    .where(eq(sharingGroupMembersTable.groupId, access.group.id))
    .orderBy(asc(authUserTable.username));

  if (!access.isManager) {
    return {
      ...basicDetails,
      members: members.map(member => ({
        ...member,
        role: member.userId === access.group.ownerId
          ? 'owner'
          : member.role,
      })),
    };
  }

  const joinRequests = await context.database
    .select({
      id: sharingGroupJoinRequestsTable.id,
      userId: sharingGroupJoinRequestsTable.userId,
      username: authUserTable.username,
      name: authUserTable.name,
      createdAt: sharingGroupJoinRequestsTable.createdAt,
    })
    .from(sharingGroupJoinRequestsTable)
    .innerJoin(authUserTable, eq(sharingGroupJoinRequestsTable.userId, authUserTable.id))
    .where(and(
      eq(sharingGroupJoinRequestsTable.groupId, access.group.id),
      eq(sharingGroupJoinRequestsTable.status, 'pending'),
    ))
    .orderBy(asc(sharingGroupJoinRequestsTable.createdAt));

  return {
    ...basicDetails,
    isOwner: access.isOwner,
    settings: {
      directoryVisible: access.group.directoryVisible,
      joinRequestsEnabled: access.group.joinRequestsEnabled,
    },
    members: members.map(member => ({
      ...member,
      role: member.userId === access.group.ownerId
        ? 'owner'
        : member.role,
    })),
    joinRequests,
  };
}

export async function getSharingGroupDeletionImpact(
  context: SharingGroupContext,
  access: SharingGroupAccess,
) {
  const members = await context.database
    .select({
      username: authUserTable.username,
      name: authUserTable.name,
    })
    .from(sharingGroupMembersTable)
    .innerJoin(authUserTable, eq(sharingGroupMembersTable.userId, authUserTable.id))
    .where(eq(sharingGroupMembersTable.groupId, access.group.id))
    .orderBy(asc(authUserTable.username));
  const instructions = await context.database
    .select({
      id: instructionsTable.id,
      name: instructionsTable.name,
    })
    .from(instructionGroupGrantsTable)
    .innerJoin(instructionsTable, eq(instructionGroupGrantsTable.instructionId, instructionsTable.id))
    .where(eq(instructionGroupGrantsTable.groupId, access.group.id))
    .orderBy(asc(instructionsTable.name));

  return {
    group: {
      id: access.group.id,
      name: access.group.name,
    },
    members,
    instructions,
  };
}

export function readGroupName(value: unknown): string | null {
  if (typeof value !== 'string')
    return null;

  const name = value.trim();
  return name.length >= 1 && name.length <= 100
    ? name
    : null;
}

export function readGroupDescription(value: unknown): string | null {
  if (typeof value !== 'string')
    return null;

  const description = value.trim();
  return description.length <= 500
    ? description
    : null;
}

export function readGroupMemberRole(value: unknown): GroupMemberRole | null {
  return value === 'manager' || value === 'member'
    ? value
    : null;
}

export function readGroupCreationPolicyInput(value: unknown): GroupCreationPolicy | null {
  return value === 'any-user' || value === 'admins-only'
    ? value
    : null;
}

export function readUsername(value: unknown): string | null {
  if (typeof value !== 'string')
    return null;

  const username = value.trim();
  return /^\w{3,30}$/.test(username)
    ? username
    : null;
}
