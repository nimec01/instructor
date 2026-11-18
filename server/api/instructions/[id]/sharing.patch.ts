import { inArray } from 'drizzle-orm';
import { updateInstruction } from '~/lib/instruction-store/service';
import { sharingGroupsTable } from '../../../db/schema';
import { instructionErrorMessage } from '../../../utils/instruction-error';
import { planNestedInstructionAccess } from '../../../utils/instruction-nesting';
import { parseAudienceGrantPatch, patchInstructionAudienceGrantsForInstructions } from '../../../utils/instruction-sharing';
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
  const hasAllowReference = Boolean(bodyValues && Object.hasOwn(bodyValues, 'allowReference'));
  const allowReference = bodyValues?.allowReference;
  if (hasAllowReference && typeof allowReference !== 'boolean')
    throw createError({ statusCode: 400, statusMessage: 'Invalid audience grant update' });
  const audienceValues = bodyValues
    ? Object.fromEntries(Object.entries(bodyValues).filter(([key]) => key !== 'includeNestedInstructions' && key !== 'allowReference'))
    : body;
  const hasAudienceValues = Boolean(audienceValues && typeof audienceValues === 'object' && Object.keys(audienceValues).length > 0);
  const patch = hasAudienceValues
    ? parseAudienceGrantPatch(audienceValues)
    : null;
  if ((hasAudienceValues && !patch) || (!patch && !hasAllowReference) || (includeNestedInstructions && !patch))
    throw createError({ statusCode: 400, statusMessage: 'Invalid audience grant update' });

  const ready = await getSharedDatabase();
  const groupIds = Object.keys(patch?.groups ?? {});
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

  if (patch) {
    const updates = [
      { instructionId: id, patch },
    ];
    if (includeNestedInstructions) {
      const nestedAccessPlan = await planNestedInstructionAccess(
        instruction.instruction,
        ownerId,
        patch,
        await getBaseRepository(event),
        ready.database,
      );
      updates.push(...nestedAccessPlan.updates);
    }

    await patchInstructionAudienceGrantsForInstructions(ready.database, updates);
  }

  if (hasAllowReference) {
    const result = await updateInstruction(repository, id, {
      yaml: instruction.yaml,
      allowReference: allowReference === true,
    });
    if (!result.ok) {
      throw createError({
        statusCode: result.error.code === 'not_found'
          ? 404
          : result.error.code === 'reference_permission_denied'
            ? 403
            : 400,
        statusMessage: instructionErrorMessage(result.error.code),
        data: { code: result.error.code },
      });
    }
    instruction.allowReference = result.data.allowReference;
  }

  const grants = await loadInstructionAudienceGrants(ready.database, [id]);
  return {
    ...(grants.get(id) ?? emptyInstructionAudienceGrants()),
    allowReference: instruction.allowReference ?? false,
  };
});
