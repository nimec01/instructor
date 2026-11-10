import {
  createSharingGroup,
  readGroupDescription,
  readGroupName,
  requireSharingGroupContext,
} from '../../utils/sharing-groups';

export default defineEventHandler(async (event) => {
  const context = await requireSharingGroupContext(event);
  const body = await readBody<{ name?: unknown; description?: unknown }>(event);
  const name = readGroupName(body.name);
  const description = readGroupDescription(body.description ?? '');

  if (!name || description === null) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Enter a Group name of 1 to 100 characters and a description of at most 500 characters.',
    });
  }

  const group = await createSharingGroup(context, { name, description });
  setResponseStatus(event, 201);
  return group;
});
