import { eq } from 'drizzle-orm';
import { authSettingsTable } from '../../../db/schema';
import {
  readGroupCreationPolicyInput,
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

  const body = await readBody<{ groupCreationPolicy?: unknown }>(event);
  const groupCreationPolicy = readGroupCreationPolicyInput(body.groupCreationPolicy);
  if (!groupCreationPolicy) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid Group creation policy.',
    });
  }

  const [settings] = await context.database
    .select({ id: authSettingsTable.id })
    .from(authSettingsTable)
    .where(eq(authSettingsTable.id, 'instance'))
    .limit(1);

  if (settings) {
    await context.database
      .update(authSettingsTable)
      .set({ groupCreationPolicy })
      .where(eq(authSettingsTable.id, 'instance'));
  } else {
    await context.database.insert(authSettingsTable).values({
      id: 'instance',
      selfRegistrationEnabled: useRuntimeConfig(event).auth.selfRegistrationEnabled,
      groupCreationPolicy,
    });
  }

  return { groupCreationPolicy };
});
