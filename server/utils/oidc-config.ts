import { z } from 'zod';

const oidcProviderSchema = z.object({
  providerId: z.string().regex(/^[a-z][a-z0-9-]*$/),
  name: z.string().trim().min(1),
  discoveryUrl: z.url().refine((value) => {
    const url = new URL(value);
    return url.protocol === 'https:'
      || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
  }, 'OIDC discovery must use HTTPS except for a loopback development provider.'),
  clientId: z.string().min(1),
  clientSecret: z.string().min(1),
  scopes: z.array(z.string().min(1)).optional(),
  emailVerificationPolicy: z.enum(['provider', 'application', 'none']),
});

export type OIDCProviderConfiguration = z.infer<typeof oidcProviderSchema>;

const oidcProvidersSchema = z.array(oidcProviderSchema).superRefine((providers, context) => {
  const ids = new Set<string>();

  for (const [index, provider] of providers.entries()) {
    if (ids.has(provider.providerId)) {
      context.addIssue({
        code: 'custom',
        message: `OIDC provider ID "${provider.providerId}" is configured more than once.`,
        path: [index, 'providerId'],
      });
    }

    ids.add(provider.providerId);
  }
});

export function parseOIDCProviders(value: unknown): OIDCProviderConfiguration[] {
  if (value === undefined || value === null || value === '')
    return [];

  let providers = value;
  if (typeof value === 'string') {
    try {
      providers = JSON.parse(value);
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error('NUXT_AUTH_OIDC_PROVIDERS must be a JSON array of provider configurations.', {
          cause: error,
        });
      }
      throw error;
    }
  }

  return oidcProvidersSchema.parse(providers);
}
