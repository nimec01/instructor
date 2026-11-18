import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInstruction } from '../app/lib/instruction-store/service';
import { createReadyDatabase } from '../server/db/client';
import { createDrizzleRepository } from '../server/db/drizzle-repository';

async function runOwnershipE2e() {
  const testDataDirectory = await mkdtemp(join(tmpdir(), 'instructor-ownership-e2e-'));
  const databasePath = `file:${join(testDataDirectory, 'local.db')}`;

  try {
    const ready = await createReadyDatabase({ dsn: databasePath });
    try {
      const result = await createInstruction(createDrizzleRepository(ready.database), {
        id: 'legacy-instruction',
        ownerId: null,
        yaml: 'name: Legacy Instruction\nsteps:\n  - text: Legacy step\n',
      });
      if (!result.ok)
        throw new Error(`Could not seed ownership test instruction: ${result.error.code}`);
    } finally {
      ready.close();
    }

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
        E2E_TEST_MATCH: 'instruction-ownership.auth.ts',
        CI: process.env.CI || 'true',
        DATABASE_URL: databasePath,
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

runOwnershipE2e().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
