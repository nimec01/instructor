import { getRepository } from '../../../utils/repository';

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? '';
  const referencedById = getQuery(event).from;
  if (typeof referencedById !== 'string') {
    throw createError({ statusCode: 400, statusMessage: 'A source instruction is required' });
  }

  const repository = await getRepository(event);
  const source = await repository.getById(referencedById);
  if (!source || !source.instruction.steps.some(step => step.instruction === id)) {
    throw createError({ statusCode: 404, statusMessage: 'Instruction not found' });
  }

  const reference = repository.getByIdForReference
    ? await repository.getByIdForReference(id)
    : await repository.getById(id).then((record) => {
        if (!record)
          return { status: 'not_found' as const };
        if (!(record.permissions?.canReference ?? (record.allowReference === true)))
          return { status: 'forbidden' as const };

        return { status: 'allowed' as const, record };
      });

  if (reference.status === 'deleted') {
    throw createError({
      statusCode: 410,
      statusMessage: 'This nested instruction has been deleted',
      data: { code: 'deleted_reference' },
    });
  }

  if (reference.status === 'not_found') {
    throw createError({ statusCode: 404, statusMessage: 'Instruction not found' });
  }

  if (reference.status !== 'allowed' || !reference.record) {
    throw createError({
      statusCode: 403,
      statusMessage: 'A nested instruction is no longer available for reference',
      data: { code: 'reference_permission_denied' },
    });
  }

  return reference.record;
});
