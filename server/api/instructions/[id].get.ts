import { getInstruction } from '~/lib/instruction-store/service';
import { getRepository } from '../../utils/repository';

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? '';

  const repository = await getRepository(event);

  const result = await getInstruction(repository, id);

  if (!result.ok) {
    throw createError({ statusCode: 404, statusMessage: 'Instruction not found' });
  }

  const canSeeInUse = !useRuntimeConfig(event).auth.enabled || result.data.permissions?.delete;
  const inUse = canSeeInUse
    ? result.data.permissions?.inUse ?? await repository.hasReferences?.(id) ?? false
    : undefined;

  return {
    ...result.data,
    ...(inUse !== undefined
      ? { inUse }
      : {}),
  };
});
