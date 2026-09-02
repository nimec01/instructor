import { listInstructions } from '~/lib/instruction-store/service';
import { getRepository } from '../../utils/repository';

export default defineEventHandler(async (event) => {
  const repository = await getRepository(event);

  return listInstructions(repository);
});
