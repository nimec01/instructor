import type { InstructionRepository } from '~/lib/instruction-store/repository';
import { createReadyDatabase } from '../db/client';
import { createDrizzleRepository } from '../db/drizzle-repository';
import { getMigrationLogger } from './logger';

let sharedRepository: InstructionRepository | null = null;

/**
 * Resolves the repository for a request. A repository placed on
 * `event.context.repository` (for example in tests) wins; otherwise a lazily
 * created Drizzle-backed shared repository is used.
 */
export async function getRepository(
  event?: { context: Record<string, unknown> },
): Promise<InstructionRepository> {
  const fromContext = event?.context.repository as InstructionRepository | undefined;

  if (fromContext) {
    return fromContext;
  }

  if (!sharedRepository) {
    getMigrationLogger().info('Applying database migrations');

    const ready = await createReadyDatabase();

    getMigrationLogger().info('Database migrations applied');

    sharedRepository = createDrizzleRepository(ready.database);
  }

  return sharedRepository;
}
