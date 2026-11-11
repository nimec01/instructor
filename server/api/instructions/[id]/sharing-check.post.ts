import { parseInstruction } from '~/lib/instruction/yaml';
import { collectNestedInstructionIds } from '../../../utils/instruction-nesting';
import { audienceHasViewGrant, emptyInstructionAudienceGrants, loadInstructionAudienceGrants, parseAudienceGrantPatch } from '../../../utils/instruction-sharing';
import { getBaseRepository, getRepository, getSharedDatabase, requireInstructionOwner } from '../../../utils/repository';

export default defineEventHandler(async (event) => {
  const ownerId = await requireInstructionOwner(event);
  if (!ownerId)
    throw createError({ statusCode: 404, statusMessage: 'Instruction not found' });

  const id = getRouterParam(event, 'id') ?? '';
  const instruction = await (await getRepository(event)).getById(id);
  if (!instruction || instruction.ownerId !== ownerId)
    throw createError({ statusCode: 404, statusMessage: 'Instruction not found' });

  const patch = parseAudienceGrantPatch(await readBody(event));
  if (!patch)
    throw createError({ statusCode: 400, statusMessage: 'Invalid audience grant update' });

  const parsed = parseInstruction(instruction.yaml);
  if (!parsed.ok)
    throw createError({ statusCode: 409, statusMessage: 'Instruction YAML is invalid' });

  const nestedIds = await collectNestedInstructionIds(parsed.data, await getBaseRepository(event));
  const grants = await loadInstructionAudienceGrants((await getSharedDatabase()).database, nestedIds);
  const inaccessibleIds = new Set<string>();

  for (const nestedId of nestedIds) {
    const childGrants = grants.get(nestedId) ?? emptyInstructionAudienceGrants();
    if (
      (patch.public?.view && !audienceHasViewGrant(childGrants, 'public'))
      || (patch.registeredUsers?.view && !audienceHasViewGrant(childGrants, 'registeredUsers'))
      || Object.entries(patch.groups ?? {}).some(([groupId, actions]) =>
        actions.view && !audienceHasViewGrant(childGrants, { groupId }),
      )
    ) {
      inaccessibleIds.add(nestedId);
    }
  }

  return { inaccessibleNestedInstructionCount: inaccessibleIds.size };
});
