import { getBaseRepository, getRepository } from '../../../utils/repository';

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

  const baseRepository = await getBaseRepository(event);
  if (!await baseRepository.getById(id)) {
    throw createError({ statusCode: 404, statusMessage: 'Instruction not found' });
  }

  const reference = repository.getByIdForReference
    ? await repository.getByIdForReference(id)
    : {
        status: 'allowed' as const,
        record: await repository.getById(id),
      };

  if (reference.status !== 'allowed' || !reference.record) {
    throw createError({
      statusCode: 403,
      statusMessage: 'A nested instruction is no longer available for reference',
      data: { code: 'reference_permission_denied' },
    });
  }

  return reference.record;
});
