import { requireInstanceAdmin } from '../../../utils/admin';
import { deleteUserAccount } from '../../../utils/user-lifecycle';

export default defineEventHandler(async (event) => {
  const { database } = await requireInstanceAdmin(event);
  const userId = getRouterParam(event, 'id') ?? '';
  const isDeleted = await deleteUserAccount(event, database, userId);
  if (!isDeleted) {
    throw createError({
      statusCode: 404,
      statusMessage: 'User not found.',
    });
  }

  setResponseStatus(event, 204);
  return null;
});
