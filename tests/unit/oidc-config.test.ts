import { describe, expect, it } from 'vitest';
import { parseOIDCProviders } from '../../server/utils/oidc-config';

describe('host OIDC configuration', () => {
  it('parses a provider configuration from deployment JSON', () => {
    expect(parseOIDCProviders(JSON.stringify([
      {
        providerId: 'company',
        name: 'Company SSO',
        discoveryUrl: 'https://idp.example.test/.well-known/openid-configuration',
        clientId: 'client-id',
        clientSecret: 'client-secret',
        emailVerificationPolicy: 'provider',
      },
    ]))).toEqual([
      {
        providerId: 'company',
        name: 'Company SSO',
        discoveryUrl: 'https://idp.example.test/.well-known/openid-configuration',
        clientId: 'client-id',
        clientSecret: 'client-secret',
        emailVerificationPolicy: 'provider',
      },
    ]);
  });

  it('accepts provider configurations already parsed by Nuxt runtime config', () => {
    const providers = [
      {
        providerId: 'company',
        name: 'Company SSO',
        discoveryUrl: 'https://idp.example.test/.well-known/openid-configuration',
        clientId: 'client-id',
        clientSecret: 'client-secret',
        emailVerificationPolicy: 'provider' as const,
      },
    ];

    expect(parseOIDCProviders(providers)).toEqual(providers);
  });

  it('accepts the no-verification email policy', () => {
    expect(parseOIDCProviders([
      {
        providerId: 'company',
        name: 'Company SSO',
        discoveryUrl: 'https://idp.example.test/.well-known/openid-configuration',
        clientId: 'client-id',
        clientSecret: 'client-secret',
        emailVerificationPolicy: 'none',
      },
    ])).toMatchObject([
      { emailVerificationPolicy: 'none' },
    ]);
  });

  it('rejects insecure discovery URLs outside loopback development providers', () => {
    expect(() => parseOIDCProviders(JSON.stringify([
      {
        providerId: 'company',
        name: 'Company SSO',
        discoveryUrl: 'http://identity.example.test/.well-known/openid-configuration',
        clientId: 'client-id',
        clientSecret: 'client-secret',
        emailVerificationPolicy: 'provider',
      },
    ]))).toThrow();
  });
});
