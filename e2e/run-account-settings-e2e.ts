import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Events, OAuth2Server } from 'oauth2-mock-server';

async function runAccountSettingsE2e() {
  const testDataDirectory = await mkdtemp(join(tmpdir(), 'instructor-account-settings-e2e-'));
  const oidcProvider = new OAuth2Server();
  let oidcProviderStarted = false;

  try {
    await oidcProvider.issuer.keys.generate('RS256');
    oidcProvider.service.on(Events.BeforeTokenSigning, (token) => {
      Object.assign(token.payload, {
        aud: 'e2e-client-id',
        email: 'account-settings-user@example.test',
        email_verified: true,
        name: 'Account Settings User',
        sub: 'account-settings-user',
      });
    });
    oidcProvider.service.on(Events.BeforeUserinfo, (response) => {
      response.body = {
        email: 'account-settings-user@example.test',
        email_verified: true,
        name: 'Account Settings User',
        sub: 'account-settings-user',
      };
    });
    await oidcProvider.start(0, '127.0.0.1');
    oidcProviderStarted = true;
    const issuerUrl = oidcProvider.issuer.url;
    if (!issuerUrl)
      throw new Error('The OIDC mock provider did not expose its issuer URL.');

    const playwright = spawn('pnpm', [
      'exec',
      'playwright',
      'test',
      '--config',
      'e2e/config/playwright.config.ts',
    ], {
      env: {
        ...process.env,
        E2E_TEST_MATCH: 'account-settings.auth.ts',
        CI: process.env.CI || 'true',
        DATABASE_URL: `file:${join(testDataDirectory, 'local.db')}`,
        NUXT_AUTH_REQUIRED: 'false',
        NUXT_AUTH_ENABLED: 'true',
        NUXT_AUTH_EMAIL_VERIFICATION_REQUIRED: 'false',
        NUXT_AUTH_USERNAME_PASSWORD_ENABLED: 'true',
        NUXT_AUTH_SELF_REGISTRATION_ENABLED: 'false',
        NUXT_AUTH_OIDC_PROVIDERS: JSON.stringify([
          {
            providerId: 'test-oidc',
            name: 'Test Identity',
            clientId: 'e2e-client-id',
            clientSecret: 'e2e-client-secret',
            discoveryUrl: new URL('/.well-known/openid-configuration', issuerUrl).toString(),
            emailVerificationPolicy: 'provider',
          },
          {
            providerId: 'secondary-oidc',
            name: 'Secondary Identity',
            clientId: 'e2e-secondary-client-id',
            clientSecret: 'e2e-secondary-client-secret',
            discoveryUrl: new URL('/.well-known/openid-configuration', issuerUrl).toString(),
            emailVerificationPolicy: 'provider',
          },
        ]),
        NUXT_AUTH_BOOTSTRAP_TOKEN: 'e2e-bootstrap-token',
        NUXT_AUTH_BASE_URL: 'http://localhost:6767',
        NUXT_AUTH_SECRET: 'e2e-secret-with-at-least-thirty-two-characters',
      },
      stdio: 'inherit',
    });

    const exitCode = await new Promise<number>((resolve, reject) => {
      playwright.once('error', reject);
      playwright.once('exit', code => resolve(code ?? 1));
    });
    process.exitCode = exitCode;
  } finally {
    if (oidcProviderStarted)
      await oidcProvider.stop();
    await rm(testDataDirectory, { recursive: true, force: true });
  }
}

runAccountSettingsE2e().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
