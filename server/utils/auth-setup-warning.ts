import type { Logger } from 'pino';

interface FirstAccountAuthConfiguration {
  enabled: boolean;
  bootstrapToken?: string;
}

export function warnIfFirstAccountSetupUnavailable(
  configuration: FirstAccountAuthConfiguration,
  hasRegisteredUsers: boolean,
  logger: Pick<Logger, 'warn'>,
): void {
  if (!configuration.enabled || hasRegisteredUsers || configuration.bootstrapToken)
    return;

  logger.warn(
    { operation: 'auth-setup' },
    'First-account registration is unavailable because NUXT_AUTH_BOOTSTRAP_TOKEN is not configured. Set it to a private one-time token before creating the first account.',
  );
}
