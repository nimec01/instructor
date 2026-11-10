import {
  getSharingGroupAccess,
  getSharingGroupDetails,
  requireSharingGroupContext,
} from '../../utils/sharing-groups';

export default defineEventHandler(async (event) => {
  const context = await requireSharingGroupContext(event);
  const access = await getSharingGroupAccess(context, getRouterParam(event, 'id') ?? '');
  return getSharingGroupDetails(context, access);
});
