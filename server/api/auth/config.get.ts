import { hasRegisteredUsers } from '../../utils/auth-state';
import { parseOIDCProviders } from '../../utils/oidc-config';
import { getSharedDatabase } from '../../utils/repository';

export default defineEventHandler(async (event) => {
  const configuration = useRuntimeConfig(event).auth;
  if (!configuration.enabled) {
    return {
      enabled: false,
      required: false,
      usernamePasswordEnabled: false,
      emailVerificationRequired: false,
      registrationAvailable: false,
      bootstrapRequired: false,
      oidcProviders: [],
    };
  }

  const oidcProviders = parseOIDCProviders(configuration.oidcProviders);
  const ready = await getSharedDatabase();
  const usersExist = await hasRegisteredUsers(ready.database);
  const bootstrapRequired = !usersExist && Boolean(configuration.bootstrapToken);
  const registrationAvailable = (bootstrapRequired || (usersExist && configuration.selfRegistrationEnabled))
    && (configuration.usernamePasswordEnabled || oidcProviders.length > 0);

  return {
    enabled: true,
    required: configuration.required,
    usernamePasswordEnabled: configuration.usernamePasswordEnabled,
    emailVerificationRequired: configuration.emailVerificationRequired,
    registrationAvailable,
    bootstrapRequired,
    oidcProviders: oidcProviders.map(provider => ({
      providerId: provider.providerId,
      name: provider.name,
    })),
  };
});
