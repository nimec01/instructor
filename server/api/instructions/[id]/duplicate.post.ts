import { duplicateInstruction } from '~/lib/instruction-store/service';
import { getRepository } from '../../../utils/repository';

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? '';

  const repository = await getRepository(event);

  const result = await duplicateInstruction(repository, id);

  if (!result.ok) {
    throw createError({
      statusCode: result.error.code === 'not_found'
        ? 404
        : 400,
      statusMessage: result.error.code === 'not_found'
        ? 'Instruction not found'
        : 'Instruction YAML is not valid',
    });
  }

  setResponseStatus(event, 201);

  return result.data;
});
