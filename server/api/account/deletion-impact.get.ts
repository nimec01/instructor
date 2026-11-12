import { requireSharingGroupContext } from '../../utils/sharing-groups';
import { getUserDeletionImpact } from '../../utils/user-lifecycle';

export default defineEventHandler(async (event) => {
  const context = await requireSharingGroupContext(event);
  const impact = await getUserDeletionImpact(context.database, context.userId);
  if (!impact) {
    throw createError({
      statusCode: 404,
      statusMessage: 'User not found.',
    });
  }
  return impact;
});
