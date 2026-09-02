import { deleteInstruction } from '~/lib/instruction-store/service';
import { getRepository } from '../../utils/repository';

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? '';

  const repository = await getRepository(event);

  const result = await deleteInstruction(repository, id);

  if (!result.ok) {
    throw createError({ statusCode: 404, statusMessage: 'Instruction not found' });
  }

  setResponseStatus(event, 204);

  return null;
});
