import { parseInstruction } from '~/lib/instruction/yaml';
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

  const parsed = parseInstruction(instruction.yaml);
  if (!parsed.ok)
    throw createError({ statusCode: 409, statusMessage: 'Instruction YAML is invalid' });

  const plan = await planNestedInstructionAccess(
    parsed.data,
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
