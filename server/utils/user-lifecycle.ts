import type { H3Event } from 'h3';
import type { InstructionDatabase } from '../db/client';
import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import {
  authUserTable,
  instructionAudienceGrantsTable,
  instructionGroupGrantsTable,
  instructionsTable,
  mediaAssetsTable,
  sharingGroupMembersTable,
  sharingGroupsTable,
} from '../db/schema';
import { getLogger } from './logger';
import { deleteCommittedMedia } from './media-service';
import { getMediaStorage } from './media-storage';
import { getMediaAssetRepository } from './repository';

export async function getUserDeletionImpact(database: InstructionDatabase, userId: string) {
  const [user] = await database
    .select({
      id: authUserTable.id,
      username: authUserTable.username,
      name: authUserTable.name,
    })
    .from(authUserTable)
    .where(eq(authUserTable.id, userId))
    .limit(1);
  if (!user)
    return null;

  const instructions = await database
    .select({
      id: instructionsTable.id,
      name: instructionsTable.name,
    })
    .from(instructionsTable)
    .where(eq(instructionsTable.ownerId, userId))
    .orderBy(asc(instructionsTable.name));
  const instructionIds = instructions.map(instruction => instruction.id);
  const ownedGroups = await database
    .select({
      id: sharingGroupsTable.id,
      name: sharingGroupsTable.name,
    })
    .from(sharingGroupsTable)
    .where(eq(sharingGroupsTable.ownerId, userId))
    .orderBy(asc(sharingGroupsTable.name));
  const groupIds = ownedGroups.map(group => group.id);
  const memberships = await database
    .select({
      id: sharingGroupsTable.id,
      name: sharingGroupsTable.name,
    })
    .from(sharingGroupMembersTable)
    .innerJoin(sharingGroupsTable, eq(sharingGroupMembersTable.groupId, sharingGroupsTable.id))
    .where(and(
      eq(sharingGroupMembersTable.userId, userId),
      ne(sharingGroupsTable.ownerId, userId),
    ))
    .orderBy(asc(sharingGroupsTable.name));

  const members = groupIds.length
    ? await database
        .select({
          groupId: sharingGroupMembersTable.groupId,
          username: authUserTable.username,
          name: authUserTable.name,
        })
        .from(sharingGroupMembersTable)
        .innerJoin(authUserTable, eq(sharingGroupMembersTable.userId, authUserTable.id))
        .where(inArray(sharingGroupMembersTable.groupId, groupIds))
        .orderBy(asc(authUserTable.username))
    : [];
  const groupGrants = groupIds.length
    ? await database
        .select({
          groupId: instructionGroupGrantsTable.groupId,
          id: instructionsTable.id,
          name: instructionsTable.name,
        })
        .from(instructionGroupGrantsTable)
        .innerJoin(instructionsTable, eq(instructionGroupGrantsTable.instructionId, instructionsTable.id))
        .where(inArray(instructionGroupGrantsTable.groupId, groupIds))
        .orderBy(asc(instructionsTable.name))
    : [];
  const audienceGrants = instructionIds.length
    ? await database
        .select({
          instructionId: instructionAudienceGrantsTable.instructionId,
          audience: instructionAudienceGrantsTable.audience,
        })
        .from(instructionAudienceGrantsTable)
        .where(and(
          inArray(instructionAudienceGrantsTable.instructionId, instructionIds),
          eq(instructionAudienceGrantsTable.view, true),
        ))
    : [];
  const instructionGroupGrants = instructionIds.length
    ? await database
        .select({
          instructionId: instructionGroupGrantsTable.instructionId,
          groupId: sharingGroupsTable.id,
          groupName: sharingGroupsTable.name,
        })
        .from(instructionGroupGrantsTable)
        .innerJoin(sharingGroupsTable, eq(instructionGroupGrantsTable.groupId, sharingGroupsTable.id))
        .where(and(
          inArray(instructionGroupGrantsTable.instructionId, instructionIds),
          eq(instructionGroupGrantsTable.view, true),
        ))
    : [];
  const membershipGroupIds = memberships.map(group => group.id);
  const membershipGrants = membershipGroupIds.length
    ? await database
        .select({
          groupId: instructionGroupGrantsTable.groupId,
          id: instructionsTable.id,
          name: instructionsTable.name,
        })
        .from(instructionGroupGrantsTable)
        .innerJoin(instructionsTable, eq(instructionGroupGrantsTable.instructionId, instructionsTable.id))
        .where(inArray(instructionGroupGrantsTable.groupId, membershipGroupIds))
        .orderBy(asc(instructionsTable.name))
    : [];

  return {
    user,
    instructions: instructions.map(instruction => ({
      ...instruction,
      audiences: audienceGrants
        .filter(grant => grant.instructionId === instruction.id)
        .map(grant => grant.audience),
      groups: instructionGroupGrants
        .filter(grant => grant.instructionId === instruction.id)
        .map(grant => ({ id: grant.groupId, name: grant.groupName })),
    })),
    ownedGroups: ownedGroups.map(group => ({
      ...group,
      members: members
        .filter(member => member.groupId === group.id)
        .map(({ username, name }) => ({ username, name })),
      grantedInstructions: groupGrants
        .filter(grant => grant.groupId === group.id)
        .map(({ id, name }) => ({ id, name })),
    })),
    memberships: memberships.map(group => ({
      ...group,
      grantedInstructions: membershipGrants
        .filter(grant => grant.groupId === group.id)
        .map(({ id, name }) => ({ id, name })),
    })),
  };
}

export async function deleteUserAccount(event: H3Event, database: InstructionDatabase, userId: string): Promise<boolean> {
  const [user] = await database
    .select({ id: authUserTable.id })
    .from(authUserTable)
    .where(eq(authUserTable.id, userId))
    .limit(1);
  if (!user)
    return false;

  const ownedInstructions = await database
    .select({ id: instructionsTable.id })
    .from(instructionsTable)
    .where(eq(instructionsTable.ownerId, userId));
  const instructionIds = ownedInstructions.map(instruction => instruction.id);
  const assets = instructionIds.length
    ? await database
        .select({ id: mediaAssetsTable.id, objectKey: mediaAssetsTable.objectKey })
        .from(mediaAssetsTable)
        .where(inArray(mediaAssetsTable.instructionId, instructionIds))
    : [];

  await database.transaction(async (transaction) => {
    if (assets.length > 0) {
      await transaction
        .update(mediaAssetsTable)
        .set({
          status: 'deleting',
          updatedAt: new Date(),
        })
        .where(inArray(mediaAssetsTable.id, assets.map(asset => asset.id)));
    }
    await transaction
      .delete(authUserTable)
      .where(eq(authUserTable.id, userId));
  });

  if (assets.length > 0) {
    try {
      await deleteCommittedMedia(assets.map(asset => asset.objectKey), await getMediaAssetRepository(event), getMediaStorage(event));
    } catch (error) {
      getLogger().error({ err: error, userId }, 'Failed to clean up media for deleted User');
    }
  }

  return true;
}
