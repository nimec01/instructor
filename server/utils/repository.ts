import type { H3Event } from 'h3';
import type { ReadyDatabase } from '../db/client';
import type { InstructionRepository } from '~/lib/instruction-store/repository';
import { createReadyDatabase } from '../db/client';
import { createDrizzleRepository } from '../db/drizzle-repository';
import { createMediaAssetRepository } from '../db/media-assets';
import { getAuthHandler } from './auth';
import { createVerificationEmailSender } from './auth-email';
import { loadInstructionAudienceGrants, loadReferencedInstructionIds, loadUserSharingGroupIds } from './instruction-sharing';
import { getMigrationLogger } from './logger';
import { parseOIDCProviders } from './oidc-config';
import { createInstructionAccessRepository } from './owner-repository';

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
  event?: H3Event,
): Promise<InstructionRepository> {
  const repository = await getBaseRepository(event);

  if (!event || !useRuntimeConfig(event).auth.enabled)
    return repository;

  const ready = await getSharedDatabase();
  const userId = await getRequestUserId(event);
  return createInstructionAccessRepository(
    repository,
    userId,
    ids => loadInstructionAudienceGrants(ready.database, ids),
    () => loadUserSharingGroupIds(ready.database, userId),
    ids => loadReferencedInstructionIds(ready.database, ids),
  );
}

export async function getBaseRepository(
  event?: H3Event,
): Promise<InstructionRepository> {
  const fromContext = event?.context.repository as InstructionRepository | undefined;

  let repository = fromContext;
  if (!repository) {
    if (!sharedRepository)
      sharedRepository = createDrizzleRepository((await getSharedDatabase()).database);
    repository = sharedRepository;
  }

  return repository;
}

export async function getMediaAssetRepository(event?: H3Event) {
  const fromContext = event?.context.mediaAssetRepository as ReturnType<typeof createMediaAssetRepository> | undefined;
  if (fromContext)
    return fromContext;
  return createMediaAssetRepository((await getSharedDatabase()).database);
}

export async function getRequestUserId(event: H3Event): Promise<string | null> {
  const configuration = useRuntimeConfig(event).auth;
  if (!configuration.enabled)
    return null;

  const ready = await getSharedDatabase();
  const verificationEmailSender = configuration.emailVerificationRequired
    ? createVerificationEmailSender(configuration.smtp)
    : undefined;
  const session = await getAuthHandler(ready.database, {
    enabled: configuration.enabled,
    usernamePasswordEnabled: configuration.usernamePasswordEnabled,
    selfRegistrationEnabled: configuration.selfRegistrationEnabled,
    bootstrapToken: configuration.bootstrapToken || undefined,
    emailVerificationRequired: configuration.emailVerificationRequired,
    verificationEmailSender,
    oidcProviders: parseOIDCProviders(configuration.oidcProviders),
    baseURL: configuration.baseURL,
    secret: configuration.secret,
  }).getSession(event.headers);
  return session?.user.id ?? null;
}

export async function requireInstructionOwner(event: H3Event): Promise<string | null> {
  if (!useRuntimeConfig(event).auth.enabled)
    return null;

  const userId = await getRequestUserId(event);
  if (!userId) {
    throw createError({
      statusCode: 401,
    });
  }

  return userId;
}
