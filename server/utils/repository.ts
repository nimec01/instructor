import type { ReadyDatabase } from '../db/client';
import type { InstructionRepository } from '~/lib/instruction-store/repository';
import { createReadyDatabase } from '../db/client';
import { createDrizzleRepository } from '../db/drizzle-repository';
import { createMediaAssetRepository } from '../db/media-assets';
import { getMigrationLogger } from './logger';

let sharedRepository: InstructionRepository | null = null;
let sharedReadyDatabase: Promise<ReadyDatabase> | null = null;

export async function getSharedDatabase(): Promise<ReadyDatabase> {
  if (!sharedReadyDatabase) {
    sharedReadyDatabase = (async () => {
      getMigrationLogger().info('Applying database migrations');
      const ready = await createReadyDatabase();
      getMigrationLogger().info('Database migrations applied');
      return ready;
    })().catch((error: unknown) => {
      sharedReadyDatabase = null;
      throw error;
    });
  }
  return sharedReadyDatabase;
}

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

  if (!sharedRepository)
    sharedRepository = createDrizzleRepository((await getSharedDatabase()).database);

  return sharedRepository;
}

export async function getMediaAssetRepository(event?: { context: Record<string, unknown> }) {
  const fromContext = event?.context.mediaAssetRepository as ReturnType<typeof createMediaAssetRepository> | undefined;
  if (fromContext)
    return fromContext;
  return createMediaAssetRepository((await getSharedDatabase()).database);
}
