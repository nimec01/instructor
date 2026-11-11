import { asc } from 'drizzle-orm';
import { authUserTable } from '../../../db/schema';
import { requireInstanceAdmin } from '../../../utils/admin';

export default defineEventHandler(async (event) => {
  const { database } = await requireInstanceAdmin(event);
  return database
    .select({
      id: authUserTable.id,
      username: authUserTable.username,
      name: authUserTable.name,
      email: authUserTable.email,
      role: authUserTable.role,
      suspended: authUserTable.banned,
    })
    .from(authUserTable)
    .orderBy(asc(authUserTable.username));
});
