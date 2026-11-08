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

async function startE2eServer() {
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

    const app = spawn('pnpm', ['dev'], {
      env: {
        ...process.env,
        DATABASE_URL: `file:${join(testDataDirectory, 'local.db')}`,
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
      if (app.exitCode === null)
        app.kill(signal);
    };
    const handleInterrupt = () => forwardSignal('SIGINT');
    const handleTermination = () => forwardSignal('SIGTERM');
    process.on('SIGINT', handleInterrupt);
    process.on('SIGTERM', handleTermination);

    try {
      const exitCode = await new Promise<number>((resolve, reject) => {
        app.once('error', reject);
        app.once('exit', (code, signal) => {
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

startE2eServer().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
