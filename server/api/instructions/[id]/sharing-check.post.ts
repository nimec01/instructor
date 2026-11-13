import { planNestedInstructionAccess } from '../../../utils/instruction-nesting';
import { parseAudienceGrantPatch } from '../../../utils/instruction-sharing';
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

  const plan = await planNestedInstructionAccess(
    instruction.instruction,
    ownerId,
    patch,
    await getBaseRepository(event),
    (await getSharedDatabase()).database,
  );
  return {
    inaccessibleNestedInstructionCount: plan.inaccessibleInstructionCount,
    grantableNestedInstructionCount: plan.grantableInstructionCount,
    ungrantableNestedInstructionCount: plan.ungrantableInstructionCount,
  };
});
