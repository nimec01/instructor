import { loadInstructionAudienceGrants } from '../../../utils/instruction-sharing';
import { getRepository, getSharedDatabase, requireInstructionOwner } from '../../../utils/repository';

export default defineEventHandler(async (event) => {
  const ownerId = await requireInstructionOwner(event);
  if (!ownerId)
    throw createError({ statusCode: 404, statusMessage: 'Instruction not found' });

  const id = getRouterParam(event, 'id') ?? '';
  const repository = await getRepository(event);
  const instruction = await repository.getById(id);
  if (!instruction || instruction.ownerId !== ownerId)
    throw createError({ statusCode: 404, statusMessage: 'Instruction not found' });

  const ready = await getSharedDatabase();
  const grants = await loadInstructionAudienceGrants(ready.database, [id]);
  return grants.get(id) ?? {
    public: { view: false, edit: false, duplicate: false },
    registeredUsers: { view: false, edit: false, duplicate: false },
    groups: {},
  };
});
