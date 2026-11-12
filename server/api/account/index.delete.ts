import { requireSharingGroupContext } from '../../utils/sharing-groups';
import { deleteUserAccount } from '../../utils/user-lifecycle';

export default defineEventHandler(async (event) => {
  const context = await requireSharingGroupContext(event);
  const isDeleted = await deleteUserAccount(event, context.database, context.userId);
  if (!isDeleted) {
    throw createError({
      statusCode: 404,
      statusMessage: 'User not found.',
    });
  }

  setResponseStatus(event, 204);
  return null;
});
