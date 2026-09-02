import { createInstruction } from '~/lib/instruction-store/service';
import { getRepository } from '../../utils/repository';

export default defineEventHandler(async (event) => {
  const body = await readBody<{ id?: unknown; yaml?: unknown }>(event);

  const repository = await getRepository(event);

  const result = await createInstruction(repository, {
    id: typeof body.id === 'string' ? body.id : '',
    yaml: typeof body.yaml === 'string' ? body.yaml : '',
  });

  if (!result.ok) {
    throw createError({
      statusCode: result.error.code === 'conflict' ? 409 : 400,
      statusMessage: statusMessageFor(result.error.code),
    });
  }

  setResponseStatus(event, 201);

  return result.data;
});

function statusMessageFor(code: string): string {
  switch (code) {
    case 'missing_id':
      return 'An instruction id is required';
    case 'missing_yaml':
      return 'Instruction YAML is required';
    case 'conflict':
      return 'An instruction with this id already exists';
    default:
      return 'Bad request';
  }
}
