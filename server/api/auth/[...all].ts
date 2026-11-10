import type { AuthRequestHandler } from '../../utils/auth';
import { toWebRequest } from 'h3';
import { createAuthHandler } from '../../utils/auth';
import { createVerificationEmailSender } from '../../utils/auth-email';
import { parseOIDCProviders } from '../../utils/oidc-config';
import { getSharedDatabase } from '../../utils/repository';

let authHandler: AuthRequestHandler | undefined;

export default defineEventHandler(async (event) => {
  const configuration = useRuntimeConfig(event).auth;
  if (!configuration.enabled)
    return new Response(null, { status: 404 });

  if (!authHandler) {
    const ready = await getSharedDatabase();
    const verificationEmailSender = configuration.emailVerificationRequired
      ? createVerificationEmailSender(configuration.smtp)
      : undefined;

    authHandler = createAuthHandler(ready.database, {
      enabled: configuration.enabled,
      usernamePasswordEnabled: configuration.usernamePasswordEnabled,
      selfRegistrationEnabled: configuration.selfRegistrationEnabled,
      bootstrapToken: configuration.bootstrapToken || undefined,
      emailVerificationRequired: configuration.emailVerificationRequired,
      verificationEmailSender,
      oidcProviders: parseOIDCProviders(configuration.oidcProviders),
      baseURL: configuration.baseURL,
      secret: configuration.secret,
    });
  }

  return authHandler(toWebRequest(event));
});
