import { inArray } from 'drizzle-orm';
import { parseInstruction } from '~/lib/instruction/yaml';
import { sharingGroupsTable } from '../../../db/schema';
import { collectNestedInstructionIds } from '../../../utils/instruction-nesting';
import { audienceHasViewGrant, emptyInstructionAudienceGrants, loadInstructionAudienceGrants, parseAudienceGrantPatch, patchInstructionAudienceGrantsForInstructions } from '../../../utils/instruction-sharing';
import { getBaseRepository, getRepository, getSharedDatabase, requireInstructionOwner } from '../../../utils/repository';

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
  const bodyValues = body && typeof body === 'object' && !Array.isArray(body)
    ? body as Record<string, unknown>
    : null;
  const includeNestedInstructions = bodyValues?.includeNestedInstructions === true;
  if (bodyValues?.includeNestedInstructions !== undefined && typeof bodyValues.includeNestedInstructions !== 'boolean')
    throw createError({ statusCode: 400, statusMessage: 'Invalid audience grant update' });
  const patch = parseAudienceGrantPatch(bodyValues
    ? Object.fromEntries(Object.entries(bodyValues).filter(([key]) => key !== 'includeNestedInstructions'))
    : body);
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

  const updates = [
    { instructionId: id, patch },
  ];
  if (includeNestedInstructions) {
    const parsed = parseInstruction(instruction.yaml);
    if (!parsed.ok)
      throw createError({ statusCode: 409, statusMessage: 'Instruction YAML is invalid' });

    const baseRepository = await getBaseRepository(event);
    const nestedIds = await collectNestedInstructionIds(parsed.data, baseRepository);
    const nestedGrants = await loadInstructionAudienceGrants(ready.database, nestedIds);
    for (const nestedId of nestedIds) {
      if (!await baseRepository.getById(nestedId))
        continue;
      const current = nestedGrants.get(nestedId) ?? emptyInstructionAudienceGrants();
      const childPatch: typeof patch = {};

      if (patch.public?.view && !audienceHasViewGrant(current, 'public')) {
        childPatch.public = { ...current.public, view: true };
      }
      if (patch.registeredUsers?.view && !audienceHasViewGrant(current, 'registeredUsers')) {
        childPatch.registeredUsers = { ...current.registeredUsers, view: true };
      }
      for (const [groupId, actions] of Object.entries(patch.groups ?? {})) {
        if (actions.view && !audienceHasViewGrant(current, { groupId })) {
          childPatch.groups ??= {};
          childPatch.groups[groupId] = {
            ...(current.groups[groupId] ?? { view: false, edit: false, duplicate: false }),
            view: true,
          };
        }
      }

      if (Object.keys(childPatch).length > 0)
        updates.push({ instructionId: nestedId, patch: childPatch });
    }
  }

  await patchInstructionAudienceGrantsForInstructions(ready.database, updates);
  const grants = await loadInstructionAudienceGrants(ready.database, [id]);
  return grants.get(id) ?? emptyInstructionAudienceGrants();
});
