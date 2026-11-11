import { and, eq, ne } from 'drizzle-orm';
import { authSessionTable, authUserTable } from '../../../db/schema';
import { requireInstanceAdmin } from '../../../utils/admin';

export default defineEventHandler(async (event) => {
  const { database, userId: adminId } = await requireInstanceAdmin(event);
  const userId = getRouterParam(event, 'id') ?? '';
  const body = await readBody<{ suspended?: unknown }>(event);
  const suspended = body.suspended;

  if (typeof suspended !== 'boolean') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Choose whether the User should be suspended.',
    });
  }
  if (suspended && userId === adminId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'You cannot suspend your own account.',
    });
  }

  const [target] = await database
    .select({
      id: authUserTable.id,
      role: authUserTable.role,
    })
    .from(authUserTable)
    .where(eq(authUserTable.id, userId))
    .limit(1);
  if (!target) {
    throw createError({
      statusCode: 404,
      statusMessage: 'User not found.',
    });
  }

  if (suspended && target.role === 'admin') {
    const [remainingAdmin] = await database
      .select({ id: authUserTable.id })
      .from(authUserTable)
      .where(and(
        eq(authUserTable.role, 'admin'),
        eq(authUserTable.banned, false),
        ne(authUserTable.id, userId),
      ))
      .limit(1);
    if (!remainingAdmin) {
      throw createError({
        statusCode: 409,
        statusMessage: 'The last active instance administrator cannot be suspended.',
      });
    }
  }

  await database.transaction(async (transaction) => {
    await transaction
      .update(authUserTable)
      .set({
        banned: suspended,
        banReason: suspended ? 'Suspended by an instance administrator.' : null,
        banExpires: null,
      })
      .where(eq(authUserTable.id, userId));

    if (suspended) {
      await transaction
        .delete(authSessionTable)
        .where(eq(authSessionTable.userId, userId));
    }
  });

  return { id: userId, suspended };
});
