import { authUserTable } from '../../db/schema';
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
  const users = await ready.database
    .select({ id: authUserTable.id })
    .from(authUserTable)
    .limit(1);
  const bootstrapRequired = users.length === 0 && Boolean(configuration.bootstrapToken);
  const registrationAvailable = configuration.usernamePasswordEnabled
    && (bootstrapRequired || (users.length > 0 && configuration.selfRegistrationEnabled));

  return {
    enabled: true,
    usernamePasswordEnabled: configuration.usernamePasswordEnabled,
    emailVerificationRequired: configuration.emailVerificationRequired,
    registrationAvailable,
    bootstrapRequired,
  };
});
