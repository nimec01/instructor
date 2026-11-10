import {
  readGroupCreationPolicy,
  requireSharingGroupContext,
} from '../../../utils/sharing-groups';

export default defineEventHandler(async (event) => {
  const context = await requireSharingGroupContext(event);
  if (context.userRole !== 'admin') {
    throw createError({
      statusCode: 403,
      statusMessage: 'Instance administrator access required.',
    });
  }

  return {
    groupCreationPolicy: await readGroupCreationPolicy(context.database),
  };
});
