import type { StartedS3MockContainer } from '@testcontainers/s3mock';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { S3MockContainer } from '@testcontainers/s3mock';

const bucket = 'instructor-e2e';
const accessKeyId = 'instructor-e2e-access-key';
const secretAccessKey = 'instructor-e2e-secret-key';

async function runE2e() {
  const testDataDirectory = await mkdtemp(join(tmpdir(), 'instructor-e2e-'));
  let s3Mock: StartedS3MockContainer | undefined;

  try {
    s3Mock = await new S3MockContainer('adobe/s3mock:latest')
      .withAccessKeyId(accessKeyId)
      .withSecretAccessKey(secretAccessKey)
      .start();

    const endpoint = s3Mock.getHttpConnectionUrl();
    const s3Client = new S3Client({
      endpoint,
      region: 'auto',
      forcePathStyle: true,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });

    try {
      await s3Client.send(new CreateBucketCommand({ Bucket: bucket }));
    } finally {
      s3Client.destroy();
    }

    const playwright = spawn('pnpm', [
      'exec',
      'playwright',
      'test',
      '--pass-with-no-tests',
      ...process.argv.slice(2),
    ], {
      env: {
        ...process.env,
        // Avoid reusing a server that does not have this run's storage config.
        CI: process.env.CI || 'true',
        DATABASE_URL: `file:${join(testDataDirectory, 'local.db')}`,
        NUXT_AUTH_ENABLED: 'true',
        NUXT_AUTH_USERNAME_PASSWORD_ENABLED: 'true',
        NUXT_AUTH_SELF_REGISTRATION_ENABLED: 'false',
        NUXT_AUTH_BOOTSTRAP_TOKEN: 'e2e-bootstrap-token',
        NUXT_AUTH_BASE_URL: 'http://localhost:3000',
        NUXT_AUTH_SECRET: 'e2e-secret-with-at-least-thirty-two-characters',
        NUXT_MEDIA_STORAGE_ENDPOINT: endpoint,
        NUXT_MEDIA_STORAGE_BUCKET: bucket,
        NUXT_MEDIA_STORAGE_REGION: 'auto',
        NUXT_MEDIA_STORAGE_ACCESS_KEY_ID: accessKeyId,
        NUXT_MEDIA_STORAGE_SECRET_ACCESS_KEY: secretAccessKey,
        NUXT_MEDIA_STORAGE_FORCE_PATH_STYLE: 'true',
      },
      stdio: 'inherit',
    });

    const forwardSignal = (signal: NodeJS.Signals) => {
      if (playwright.exitCode === null)
        playwright.kill(signal);
    };
    const handleInterrupt = () => forwardSignal('SIGINT');
    const handleTermination = () => forwardSignal('SIGTERM');
    process.on('SIGINT', handleInterrupt);
    process.on('SIGTERM', handleTermination);

    try {
      const exitCode = await new Promise<number>((resolve, reject) => {
        playwright.once('error', reject);
        playwright.once('exit', (code, signal) => {
          resolve(code ?? (signal === 'SIGINT'
            ? 130
            : 1));
        });
      });
      process.exitCode = exitCode;
    } finally {
      process.off('SIGINT', handleInterrupt);
      process.off('SIGTERM', handleTermination);
    }
  } finally {
    await s3Mock?.stop();
    await rm(testDataDirectory, { recursive: true, force: true });
  }
}

runE2e().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
