import { warnIfFirstAccountSetupUnavailable } from '../utils/auth-setup-warning';
import { hasRegisteredUsers } from '../utils/auth-state';
import { getLogger } from '../utils/logger';
import { getSharedDatabase } from '../utils/repository';

export default defineNitroPlugin(() => {
  const configuration = useRuntimeConfig().auth;
  if (!configuration.enabled || configuration.bootstrapToken)
    return;

  const logger = getLogger().child({ operation: 'auth-setup' });
  void getSharedDatabase()
    .then(({ database }) => hasRegisteredUsers(database))
    .then(usersExist => warnIfFirstAccountSetupUnavailable(configuration, usersExist, logger))
    .catch((error: unknown) => {
      logger.error({ err: error }, 'Failed to check first-account setup readiness');
    });
});
