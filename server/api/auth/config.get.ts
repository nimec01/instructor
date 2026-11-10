import { hasRegisteredUsers } from '../../utils/auth-state';
import { getSharedDatabase } from '../../utils/repository';

export default defineEventHandler(async (event) => {
  const configuration = useRuntimeConfig(event).auth;
  if (!configuration.enabled) {
    return {
      enabled: false,
      usernamePasswordEnabled: false,
      emailVerificationRequired: false,
      registrationAvailable: false,
      bootstrapRequired: false,
    };
  }

  const ready = await getSharedDatabase();
  const usersExist = await hasRegisteredUsers(ready.database);
  const bootstrapRequired = !usersExist && Boolean(configuration.bootstrapToken);
  const registrationAvailable = configuration.usernamePasswordEnabled
    && (bootstrapRequired || (usersExist && configuration.selfRegistrationEnabled));

  return {
    enabled: true,
    usernamePasswordEnabled: configuration.usernamePasswordEnabled,
    emailVerificationRequired: configuration.emailVerificationRequired,
    registrationAvailable,
    bootstrapRequired,
  };
});
