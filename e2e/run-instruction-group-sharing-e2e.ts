import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function runInstructionGroupSharingE2e() {
  const testDataDirectory = await mkdtemp(join(tmpdir(), 'instructor-instruction-group-sharing-e2e-'));

  try {
    const playwright = spawn('pnpm', [
      'exec',
      'playwright',
      'test',
      '--config',
      'e2e/config/playwright.config.ts',
      ...process.argv.slice(2),
    ], {
      env: {
        ...process.env,
        E2E_TEST_MATCH: 'instruction-group-sharing.auth.ts',
        CI: process.env.CI || 'true',
        DATABASE_URL: `file:${join(testDataDirectory, 'local.db')}`,
        NUXT_AUTH_REQUIRED: 'false',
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

    const exitCode = await new Promise<number>((resolve, reject) => {
      playwright.once('error', reject);
      playwright.once('exit', code => resolve(code ?? 1));
    });
    process.exitCode = exitCode;
  } finally {
    await rm(testDataDirectory, { recursive: true, force: true });
  }
}

runInstructionGroupSharingE2e().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
