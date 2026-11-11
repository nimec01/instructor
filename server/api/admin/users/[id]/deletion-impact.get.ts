import { requireInstanceAdmin } from '../../../../utils/admin';
import { getUserDeletionImpact } from '../../../../utils/user-lifecycle';

export default defineEventHandler(async (event) => {
  const { database } = await requireInstanceAdmin(event);
  const impact = await getUserDeletionImpact(database, getRouterParam(event, 'id') ?? '');
  if (!impact) {
    throw createError({
      statusCode: 404,
      statusMessage: 'User not found.',
    });
  }
  return impact;
});
