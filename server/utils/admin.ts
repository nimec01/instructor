import type { H3Event } from 'h3';
import type { ReadyDatabase } from '../db/client';
import { eq } from 'drizzle-orm';
import { authUserTable } from '../db/schema';
import { getRequestUserId, getSharedDatabase } from './repository';

export interface InstanceAdminContext {
  database: ReadyDatabase['database'];
  userId: string;
}

export async function requireInstanceAdmin(event: H3Event): Promise<InstanceAdminContext> {
  if (!useRuntimeConfig(event).auth.enabled) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Account administration requires account authentication.',
    });
  }

  const userId = await getRequestUserId(event);
  if (!userId) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Authentication required.',
    });
  }

  const { database } = await getSharedDatabase();
  const [user] = await database
    .select({
      id: authUserTable.id,
      role: authUserTable.role,
    })
    .from(authUserTable)
    .where(eq(authUserTable.id, userId))
    .limit(1);

  if (!user) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Authentication required.',
    });
  }
  if (user.role !== 'admin') {
    throw createError({
      statusCode: 403,
      statusMessage: 'Instance administrator access required.',
    });
  }

  return { database, userId: user.id };
}
