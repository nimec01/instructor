import type { InstructionDatabase } from '../db/client';
import { and, eq, inArray } from 'drizzle-orm';
import {
  instructionAudienceGrantsTable,
  instructionGroupGrantsTable,
  instructionStepsTable,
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

export function audienceHasViewGrant(
  grants: InstructionAudienceGrants,
  audience: 'public' | 'registeredUsers' | { groupId: string },
): boolean {
  if (audience === 'public')
    return grants.public.view;
  if (audience === 'registeredUsers')
    return grants.public.view || grants.registeredUsers.view;
  return grants.public.view
    || grants.registeredUsers.view
    || Boolean(grants.groups[audience.groupId]?.view);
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

export async function loadReferencedInstructionIds(
  database: InstructionDatabase,
  instructionIds: string[],
): Promise<Set<string>> {
  const referencedIds = new Set<string>();
  for (let offset = 0; offset < instructionIds.length; offset += 500) {
    const rows = await database
      .select({ instructionId: instructionStepsTable.instruction })
      .from(instructionStepsTable)
      .where(inArray(instructionStepsTable.instruction, instructionIds.slice(offset, offset + 500)));

    for (const row of rows) {
      if (row.instructionId)
        referencedIds.add(row.instructionId);
    }
  }

  return referencedIds;
}

export async function patchInstructionAudienceGrants(
  database: InstructionDatabase,
  instructionId: string,
  patch: AudienceGrantPatch,
): Promise<void> {
  await patchInstructionAudienceGrantsForInstructions(database, [
    { instructionId, patch },
  ]);
}

export async function patchInstructionAudienceGrantsForInstructions(
  database: InstructionDatabase,
  updates: Array<{ instructionId: string; patch: AudienceGrantPatch }>,
): Promise<void> {
  await database.transaction(async (tx) => {
    for (const { instructionId, patch } of updates) {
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
    }
  });
}

export function parseAudienceGrantPatch(body: unknown): AudienceGrantPatch | null {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    return null;

  const values = body as Record<string, unknown>;
  const allowedAudiences = new Set(['public', 'registeredUsers', 'groups']);
  if (Object.keys(values).length === 0 || Object.keys(values).some(key => !allowedAudiences.has(key)))
    return null;

  const patch: AudienceGrantPatch = {};
  for (const [key, value] of Object.entries(values)) {
    if (key === 'groups') {
      if (!value || typeof value !== 'object' || Array.isArray(value))
        return null;

      const groups: Record<string, AudienceActions> = {};
      for (const [groupId, grantValue] of Object.entries(value)) {
        const grant = parseActions(grantValue);
        if (!grant || !groupId)
          return null;
        groups[groupId] = grant;
      }
      patch.groups = groups;
      continue;
    }

    const grant = parseActions(value);
    if (!grant)
      return null;

    if (key === 'public')
      patch.public = grant;
    else
      patch.registeredUsers = grant;
  }

  return patch;
}

function parseActions(value: unknown): AudienceActions | null {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return null;

  const actions = value as Record<string, unknown>;
  if (Object.keys(actions).length !== 3
    || typeof actions.view !== 'boolean'
    || typeof actions.edit !== 'boolean'
    || typeof actions.duplicate !== 'boolean'
    || (!actions.view && (actions.edit || actions.duplicate))) {
    return null;
  }

  return {
    view: actions.view,
    edit: actions.edit,
    duplicate: actions.duplicate,
  };
}
