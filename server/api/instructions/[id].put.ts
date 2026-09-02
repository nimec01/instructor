import { updateInstruction } from '~/lib/instruction-store/service';
import { getRepository } from '../../utils/repository';

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? '';
  const body = await readBody<{ yaml?: unknown }>(event);

  const repository = await getRepository(event);

  const result = await updateInstruction(repository, id, {
    yaml: typeof body.yaml === 'string' ? body.yaml : '',
  });

  if (!result.ok) {
    if (result.error.code === 'not_found') {
      throw createError({ statusCode: 404, statusMessage: 'Instruction not found' });
    }

    throw createError({ statusCode: 400, statusMessage: 'Instruction YAML is required' });
  }

  return result.data;
});
