import type { InstructionDatabase } from '../db/client';
import { and, eq, inArray } from 'drizzle-orm';
import {
  instructionAudienceGrantsTable,
  instructionGroupGrantsTable,
  sharingGroupMembersTable,
} from '../db/schema';

export type InstructionAudience = 'public' | 'registered-users';

export interface AudienceActions {
  view: boolean;
  edit: boolean;
  duplicate: boolean;
}

export interface InstructionAudienceGrants {
  public: AudienceActions;
  registeredUsers: AudienceActions;
  groups: Record<string, AudienceActions>;
}

export interface AudienceGrantPatch {
  public?: AudienceActions;
  registeredUsers?: AudienceActions;
  groups?: Record<string, AudienceActions>;
}

const noActions: AudienceActions = {
  view: false,
  edit: false,
  duplicate: false,
};

export function emptyInstructionAudienceGrants(): InstructionAudienceGrants {
  return {
    public: { ...noActions },
    registeredUsers: { ...noActions },
    groups: {},
  };
}

export async function loadInstructionAudienceGrants(
  database: InstructionDatabase,
  instructionIds: string[],
): Promise<Map<string, InstructionAudienceGrants>> {
  const grantsByInstruction = new Map<string, InstructionAudienceGrants>();
  if (instructionIds.length === 0)
    return grantsByInstruction;

  for (let offset = 0; offset < instructionIds.length; offset += 500) {
    const rows = await database
      .select()
      .from(instructionAudienceGrantsTable)
      .where(inArray(instructionAudienceGrantsTable.instructionId, instructionIds.slice(offset, offset + 500)));

    for (const row of rows) {
      let grants = grantsByInstruction.get(row.instructionId);
      if (!grants) {
        grants = emptyInstructionAudienceGrants();
        grantsByInstruction.set(row.instructionId, grants);
      }

      grants[row.audience === 'public'
        ? 'public'
        : 'registeredUsers'] = {
        view: row.view,
        edit: row.edit,
        duplicate: row.duplicate,
      };
    }
  }

  for (let offset = 0; offset < instructionIds.length; offset += 500) {
    const rows = await database
      .select()
      .from(instructionGroupGrantsTable)
      .where(inArray(instructionGroupGrantsTable.instructionId, instructionIds.slice(offset, offset + 500)));

    for (const row of rows) {
      let grants = grantsByInstruction.get(row.instructionId);
      if (!grants) {
        grants = emptyInstructionAudienceGrants();
        grantsByInstruction.set(row.instructionId, grants);
      }

      grants.groups[row.groupId] = {
        view: row.view,
        edit: row.edit,
        duplicate: row.duplicate,
      };
    }
  }

  return grantsByInstruction;
}

export async function loadUserSharingGroupIds(
  database: InstructionDatabase,
  userId: string | null,
): Promise<Set<string>> {
  if (!userId)
    return new Set();

  const memberships = await database
    .select({ groupId: sharingGroupMembersTable.groupId })
    .from(sharingGroupMembersTable)
    .where(eq(sharingGroupMembersTable.userId, userId));

  return new Set(memberships.map(membership => membership.groupId));
}

export async function patchInstructionAudienceGrants(
  database: InstructionDatabase,
  instructionId: string,
  patch: AudienceGrantPatch,
): Promise<void> {
  await database.transaction(async (tx) => {
    for (const key of ['public', 'registeredUsers'] as const) {
      const actions = patch[key];
      if (!actions)
        continue;

      const audience: InstructionAudience = key === 'public'
        ? 'public'
        : 'registered-users';
      if (!actions.view && !actions.edit && !actions.duplicate) {
        await tx
          .delete(instructionAudienceGrantsTable)
          .where(and(
            eq(instructionAudienceGrantsTable.instructionId, instructionId),
            eq(instructionAudienceGrantsTable.audience, audience),
          ));
        continue;
      }

      await tx
        .insert(instructionAudienceGrantsTable)
        .values({
          instructionId,
          audience,
          ...actions,
        })
        .onConflictDoUpdate({
          target: [instructionAudienceGrantsTable.instructionId, instructionAudienceGrantsTable.audience],
          set: actions,
        });
    }

    for (const [groupId, actions] of Object.entries(patch.groups ?? {})) {
      if (!actions.view && !actions.edit && !actions.duplicate) {
        await tx
          .delete(instructionGroupGrantsTable)
          .where(and(
            eq(instructionGroupGrantsTable.instructionId, instructionId),
            eq(instructionGroupGrantsTable.groupId, groupId),
          ));
        continue;
      }

      await tx
        .insert(instructionGroupGrantsTable)
        .values({
          instructionId,
          groupId,
          ...actions,
        })
        .onConflictDoUpdate({
          target: [instructionGroupGrantsTable.instructionId, instructionGroupGrantsTable.groupId],
          set: actions,
        });
    }
  });
}
