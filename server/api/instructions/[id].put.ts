import { updateInstruction } from '~/lib/instruction-store/service';
import { getRepository } from '../../utils/repository';

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? '';
  const body = await readBody<{ yaml?: unknown }>(event);

  const repository = await getRepository(event);

  const result = await updateInstruction(repository, id, {
    yaml: typeof body.yaml === 'string'
      ? body.yaml
      : '',
  });

  if (!result.ok) {
    throw createError({
      statusCode: result.error.code === 'not_found'
        ? 404
        : 400,
      statusMessage: statusMessageFor(result.error.code),
    });
  }

  return result.data;
});

function statusMessageFor(code: string): string {
  switch (code) {
    case 'missing_yaml':
      return 'Instruction YAML is required';
    case 'invalid_yaml':
      return 'Instruction YAML is not valid';
    default:
      return 'Bad request';
  }
}
