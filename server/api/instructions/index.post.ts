import { createInstruction } from '~/lib/instruction-store/service';
import { getRepository } from '../../utils/repository';

export default defineEventHandler(async (event) => {
  const body = await readBody<{ yaml?: unknown }>(event);

  const repository = await getRepository(event);

  const result = await createInstruction(repository, {
    yaml: typeof body.yaml === 'string'
      ? body.yaml
      : '',
  });

  if (!result.ok) {
    throw createError({
      statusCode: 400,
      statusMessage: statusMessageFor(result.error.code),
    });
  }

  setResponseStatus(event, 201);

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
