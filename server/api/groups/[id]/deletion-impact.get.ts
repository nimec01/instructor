import {
  getSharingGroupAccess,
  getSharingGroupDeletionImpact,
  requireGroupOwner,
  requireSharingGroupContext,
} from '../../../utils/sharing-groups';

export default defineEventHandler(async (event) => {
  const context = await requireSharingGroupContext(event);
  const access = await getSharingGroupAccess(context, getRouterParam(event, 'id') ?? '');
  await requireGroupOwner(access);
  return getSharingGroupDeletionImpact(context, access);
});
