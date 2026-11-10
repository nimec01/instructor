import type { InstructionDatabase } from '../db/client';
import { authUserTable } from '../db/schema';

export async function hasRegisteredUsers(database: InstructionDatabase): Promise<boolean> {
  const users = await database
    .select({ id: authUserTable.id })
    .from(authUserTable)
    .limit(1);

  return users.length > 0;
}
