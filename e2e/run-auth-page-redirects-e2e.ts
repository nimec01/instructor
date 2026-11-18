import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function runAuthenticationPageRedirectsE2e(required: boolean): Promise<number> {
  const testDataDirectory = await mkdtemp(join(tmpdir(), 'instructor-auth-page-redirects-'));

  try {
    const playwright = spawn('pnpm', [
      'exec',
      'playwright',
      'test',
      '--config',
      'e2e/config/playwright.config.ts',
    ], {
      env: {
        ...process.env,
        E2E_TEST_MATCH: 'authentication-page-redirects.auth.ts',
        CI: process.env.CI || 'true',
        DATABASE_URL: `file:${join(testDataDirectory, 'local.db')}`,
        NUXT_AUTH_REQUIRED: String(required),
        NUXT_AUTH_ENABLED: 'true',
        NUXT_AUTH_EMAIL_VERIFICATION_REQUIRED: 'false',
        NUXT_AUTH_USERNAME_PASSWORD_ENABLED: 'true',
        NUXT_AUTH_SELF_REGISTRATION_ENABLED: 'true',
        NUXT_AUTH_OIDC_PROVIDERS: '[]',
        NUXT_AUTH_BOOTSTRAP_TOKEN: 'e2e-bootstrap-token',
        NUXT_AUTH_BASE_URL: 'http://localhost:3000',
        NUXT_AUTH_SECRET: 'e2e-secret-with-at-least-thirty-two-characters',
      },
      stdio: 'inherit',
    });

    return await new Promise<number>((resolve, reject) => {
      playwright.once('error', reject);
      playwright.once('exit', code => resolve(code ?? 1));
    });
  } finally {
    await rm(testDataDirectory, { recursive: true, force: true });
  }
}

async function main() {
  for (const required of [true, false]) {
    const exitCode = await runAuthenticationPageRedirectsE2e(required);
    if (exitCode !== 0) {
      process.exitCode = exitCode;
      break;
    }
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
