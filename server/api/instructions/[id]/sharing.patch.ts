import type { AudienceActions, AudienceGrantPatch } from '../../../utils/instruction-sharing';
import { inArray } from 'drizzle-orm';
import { sharingGroupsTable } from '../../../db/schema';
import { emptyInstructionAudienceGrants, loadInstructionAudienceGrants, patchInstructionAudienceGrants } from '../../../utils/instruction-sharing';
import { getRepository, getSharedDatabase, requireInstructionOwner } from '../../../utils/repository';

export default defineEventHandler(async (event) => {
  const ownerId = await requireInstructionOwner(event);
  if (!ownerId)
    throw createError({ statusCode: 404, statusMessage: 'Instruction not found' });

  const id = getRouterParam(event, 'id') ?? '';
  const repository = await getRepository(event);
  const instruction = await repository.getById(id);
  if (!instruction || instruction.ownerId !== ownerId)
    throw createError({ statusCode: 404, statusMessage: 'Instruction not found' });

  const body: unknown = await readBody(event);
  const patch = parseGrantPatch(body);
  if (!patch)
    throw createError({ statusCode: 400, statusMessage: 'Invalid audience grant update' });

  const ready = await getSharedDatabase();
  const groupIds = Object.keys(patch.groups ?? {});
  if (groupIds.length > 0) {
    const existingGroupIds = new Set<string>();
    for (let offset = 0; offset < groupIds.length; offset += 500) {
      const groups = await ready.database
        .select({ id: sharingGroupsTable.id })
        .from(sharingGroupsTable)
        .where(inArray(sharingGroupsTable.id, groupIds.slice(offset, offset + 500)));
      for (const group of groups)
        existingGroupIds.add(group.id);
    }
    if (existingGroupIds.size !== groupIds.length)
      throw createError({ statusCode: 400, statusMessage: 'Sharing Group not found' });
  }

  await patchInstructionAudienceGrants(ready.database, id, patch);
  const grants = await loadInstructionAudienceGrants(ready.database, [id]);
  return grants.get(id) ?? emptyInstructionAudienceGrants();
});

function parseGrantPatch(body: unknown): AudienceGrantPatch | null {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    return null;

  const values = body as Record<string, unknown>;
  const patch: AudienceGrantPatch = {};
  const allowedAudiences = new Set(['public', 'registeredUsers', 'groups']);
  if (Object.keys(values).length === 0 || Object.keys(values).some(key => !allowedAudiences.has(key)))
    return null;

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
