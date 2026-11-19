import type { StartedS3MockContainer } from '@testcontainers/s3mock';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { S3MockContainer } from '@testcontainers/s3mock';
import { Events, OAuth2Server } from 'oauth2-mock-server';
import { createInstruction } from '../../app/lib/instruction-store/service';
import { createReadyDatabase } from '../../server/db/client';
import { createDrizzleRepository } from '../../server/db/drizzle-repository';

const bucket = 'instructor-e2e';
const accessKeyId = 'instructor-e2e-access-key';
const secretAccessKey = 'instructor-e2e-secret-key';
const authSecret = 'e2e-secret-with-at-least-thirty-two-characters';

type SuiteName
  = | 'core'
    | 'auth'
    | 'oidc-account-controls'
    | 'account-settings'
    | 'ownership'
    | 'auth-gate'
    | 'auth-page-redirects'
    | 'account-menu'
    | 'sharing-groups'
    | 'instruction-sharing'
    | 'instruction-group-sharing'
    | 'instruction-sharing-gate'
    | 'admin-settings'
    | 'user-lifecycle';

type OidcMockName = 'account-settings' | 'oidc-account-controls';

interface AuthOptions {
  required?: boolean;
  usernamePasswordEnabled?: boolean;
  selfRegistrationEnabled?: boolean;
}

interface SuiteVariant {
  label: string;
  auth: AuthOptions;
}

interface SuiteProfile {
  testMatch: string;
  auth: AuthOptions | false;
  storage?: boolean;
  oidcMock?: OidcMockName;
  seedOwnership?: boolean;
  passWithNoTests?: boolean;
  variants?: SuiteVariant[];
}

interface OidcMock {
  configuration: string;
  stop: () => Promise<void>;
}

const suiteProfiles: Record<SuiteName, SuiteProfile> = {
  'core': {
    testMatch: '**/*.spec.ts',
    auth: false,
    storage: true,
    passWithNoTests: true,
  },
  'auth': {
    testMatch: 'authentication.auth.ts',
    auth: { selfRegistrationEnabled: false },
  },
  'oidc-account-controls': {
    testMatch: 'oidc-account-controls.auth.ts',
    auth: {
      usernamePasswordEnabled: false,
      selfRegistrationEnabled: false,
    },
    oidcMock: 'oidc-account-controls',
  },
  'account-settings': {
    testMatch: 'account-settings.auth.ts',
    auth: { selfRegistrationEnabled: false },
    oidcMock: 'account-settings',
  },
  'ownership': {
    testMatch: 'instruction-ownership.auth.ts',
    auth: {},
    seedOwnership: true,
  },
  'auth-gate': {
    testMatch: 'authentication-gate.auth.ts',
    auth: {
      required: true,
      selfRegistrationEnabled: false,
    },
  },
  'auth-page-redirects': {
    testMatch: 'authentication-page-redirects.auth.ts',
    auth: {},
    variants: [
      {
        label: 'authentication-required',
        auth: { required: true },
      },
      {
        label: 'authentication-optional',
        auth: { required: false },
      },
    ],
  },
  'account-menu': {
    testMatch: 'account-menu.auth.ts',
    auth: {},
    variants: [
      {
        label: 'self-registration-enabled',
        auth: { selfRegistrationEnabled: true },
      },
      {
        label: 'self-registration-disabled',
        auth: { selfRegistrationEnabled: false },
      },
    ],
  },
  'sharing-groups': {
    testMatch: 'sharing-groups.auth.ts',
    auth: {},
  },
  'instruction-sharing': {
    testMatch: 'instruction-sharing.auth.ts',
    auth: {},
    storage: true,
  },
  'instruction-group-sharing': {
    testMatch: 'instruction-group-sharing.auth.ts',
    auth: {},
  },
  'instruction-sharing-gate': {
    testMatch: 'instruction-sharing-gate.auth.ts',
    auth: { required: true },
  },
  'admin-settings': {
    testMatch: 'admin-settings.auth.ts',
    auth: {},
  },
  'user-lifecycle': {
    testMatch: 'user-lifecycle.auth.ts',
    auth: {},
  },
};

const authSuiteNames: SuiteName[] = [
  'auth',
  'oidc-account-controls',
  'account-settings',
  'ownership',
  'auth-gate',
  'auth-page-redirects',
  'account-menu',
  'sharing-groups',
  'instruction-sharing',
  'instruction-group-sharing',
  'instruction-sharing-gate',
  'admin-settings',
  'user-lifecycle',
];

const suiteNames = Object.keys(suiteProfiles) as SuiteName[];

function isSuiteName(value: string): value is SuiteName {
  return suiteNames.includes(value as SuiteName);
}

function parseArguments(args: string[]) {
  let suite: SuiteName | undefined;
  let authOnly = false;
  let help = false;
  const playwrightArgs: string[] = [];

  for (let index = 0; index < args.length; index++) {
    const argument = args[index];
    if (argument === undefined)
      continue;

    if (argument === '--suite') {
      const value = args[++index];
      if (value === undefined || value.startsWith('--'))
        throw new Error('--suite requires a suite name.');
      if (!isSuiteName(value))
        throw new Error(`Unknown E2E suite "${value}".`);
      if (suite)
        throw new Error('Specify --suite only once.');
      suite = value;
    } else if (argument.startsWith('--suite=')) {
      const value = argument.slice('--suite='.length);
      if (!isSuiteName(value))
        throw new Error(`Unknown E2E suite "${value}".`);
      if (suite)
        throw new Error('Specify --suite only once.');
      suite = value;
    } else if (argument === '--auth-only') {
      authOnly = true;
    } else if (argument === '--help' || argument === '-h') {
      help = true;
    } else if (argument === '--') {
      continue;
    } else {
      playwrightArgs.push(argument);
    }
  }

  if (suite && authOnly)
    throw new Error('--suite and --auth-only cannot be combined.');

  return {
    suite,
    authOnly,
    help,
    playwrightArgs,
  };
}

function printUsage() {
  process.stdout.write(`Usage: pnpm exec tsx e2e/setup/run-e2e.ts [--suite <name> | --auth-only] [-- <Playwright options>]

With no suite selector, runs the core and all authentication suites.
--auth-only runs all authentication suites without the core suite.
--suite selects one suite: ${suiteNames.join(', ')}.
Set E2E_BASE_URL to change the shared browser and auth-server origin.`);
}

async function seedOwnershipDatabase(databasePath: string) {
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
}

async function startOidcMock(name: OidcMockName): Promise<OidcMock> {
  const identity = name === 'account-settings'
    ? {
        email: 'account-settings-user@example.test',
        name: 'Account Settings User',
        sub: 'account-settings-user',
      }
    : {
        email: 'oidc-user@example.test',
        name: 'OIDC User',
        sub: 'oidc-user',
      };
  const oidcProvider = new OAuth2Server();
  let started = false;

  try {
    await oidcProvider.issuer.keys.generate('RS256');
    oidcProvider.service.on(Events.BeforeTokenSigning, (token) => {
      Object.assign(token.payload, {
        aud: 'e2e-client-id',
        email: identity.email,
        email_verified: true,
        name: identity.name,
        sub: identity.sub,
      });
    });
    oidcProvider.service.on(Events.BeforeUserinfo, (response) => {
      response.body = {
        email: identity.email,
        email_verified: true,
        name: identity.name,
        sub: identity.sub,
      };
    });
    await oidcProvider.start(0, '127.0.0.1');
    started = true;

    const issuerUrl = oidcProvider.issuer.url;
    if (!issuerUrl)
      throw new Error('The OIDC mock provider did not expose its issuer URL.');

    const discoveryUrl = new URL('/.well-known/openid-configuration', issuerUrl).toString();
    const providers = [
      {
        providerId: 'test-oidc',
        name: 'Test Identity',
        clientId: 'e2e-client-id',
        clientSecret: 'e2e-client-secret',
        discoveryUrl,
        emailVerificationPolicy: 'provider',
      },
    ];

    if (name === 'account-settings') {
      providers.push({
        providerId: 'secondary-oidc',
        name: 'Secondary Identity',
        clientId: 'e2e-secondary-client-id',
        clientSecret: 'e2e-secondary-client-secret',
        discoveryUrl,
        emailVerificationPolicy: 'provider',
      });
    }

    return {
      configuration: JSON.stringify(providers),
      stop: async () => {
        if (started) {
          await oidcProvider.stop();
          started = false;
        }
      },
    };
  } catch (error) {
    if (started)
      await oidcProvider.stop();
    throw error;
  }
}

async function runPlaywright(
  profile: SuiteProfile,
  playwrightArgs: string[],
  environment: NodeJS.ProcessEnv,
): Promise<number> {
  const args = [
    'exec',
    'playwright',
    'test',
    '--config',
    'e2e/setup/playwright.config.ts',
  ];

  if (profile.passWithNoTests)
    args.push('--pass-with-no-tests');
  args.push(...playwrightArgs);

  const playwright = spawn('pnpm', args, {
    env: environment,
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
    return await new Promise<number>((resolve, reject) => {
      playwright.once('error', reject);
      playwright.once('exit', (code, signal) => {
        resolve(code ?? (signal === 'SIGINT'
          ? 130
          : 1));
      });
    });
  } finally {
    process.off('SIGINT', handleInterrupt);
    process.off('SIGTERM', handleTermination);
  }
}

async function runSuiteVariant(
  name: SuiteName,
  profile: SuiteProfile,
  authOptions: AuthOptions,
  label: string,
  playwrightArgs: string[],
  artifactRunDirectory: string,
): Promise<number> {
  const testDataDirectory = await mkdtemp(join(tmpdir(), `instructor-${name}-e2e-`));
  const databasePath = `file:${join(testDataDirectory, 'local.db')}`;
  let s3Mock: StartedS3MockContainer | undefined;
  let oidcMock: OidcMock | undefined;

  try {
    if (profile.seedOwnership)
      await seedOwnershipDatabase(databasePath);

    if (profile.storage) {
      s3Mock = await new S3MockContainer('adobe/s3mock:latest')
        .withAccessKeyId(accessKeyId)
        .withSecretAccessKey(secretAccessKey)
        .start();

      const endpoint = s3Mock.getHttpConnectionUrl();
      const s3Client = new S3Client({
        endpoint,
        region: 'auto',
        forcePathStyle: true,
        credentials: { accessKeyId, secretAccessKey },
      });
      try {
        await s3Client.send(new CreateBucketCommand({ Bucket: bucket }));
      } finally {
        s3Client.destroy();
      }
    }

    if (profile.oidcMock)
      oidcMock = await startOidcMock(profile.oidcMock);

    const environment: NodeJS.ProcessEnv = {
      ...process.env,
      CI: process.env.CI || 'true',
      DATABASE_URL: databasePath,
      E2E_OUTPUT_DIR: join(artifactRunDirectory, name, label),
      E2E_TEST_MATCH: profile.testMatch,
    };

    if (profile.auth === false) {
      Object.assign(environment, {
        NUXT_AUTH_REQUIRED: 'false',
        NUXT_AUTH_ENABLED: 'false',
        NUXT_AUTH_OIDC_PROVIDERS: '[]',
      });
    } else {
      Object.assign(environment, {
        NUXT_AUTH_REQUIRED: String(authOptions.required ?? false),
        NUXT_AUTH_ENABLED: 'true',
        NUXT_AUTH_EMAIL_VERIFICATION_REQUIRED: 'false',
        NUXT_AUTH_USERNAME_PASSWORD_ENABLED: String(authOptions.usernamePasswordEnabled ?? true),
        NUXT_AUTH_SELF_REGISTRATION_ENABLED: String(authOptions.selfRegistrationEnabled ?? true),
        NUXT_AUTH_OIDC_PROVIDERS: oidcMock?.configuration ?? '[]',
        NUXT_AUTH_BOOTSTRAP_TOKEN: 'e2e-bootstrap-token',
        NUXT_AUTH_BASE_URL: 'http://localhost:6767',
        NUXT_AUTH_SECRET: authSecret,
      });
    }

    if (s3Mock) {
      const endpoint = s3Mock.getHttpConnectionUrl();
      Object.assign(environment, {
        NUXT_MEDIA_STORAGE_ENDPOINT: endpoint,
        NUXT_MEDIA_STORAGE_BUCKET: bucket,
        NUXT_MEDIA_STORAGE_REGION: 'auto',
        NUXT_MEDIA_STORAGE_ACCESS_KEY_ID: accessKeyId,
        NUXT_MEDIA_STORAGE_SECRET_ACCESS_KEY: secretAccessKey,
        NUXT_MEDIA_STORAGE_FORCE_PATH_STYLE: 'true',
      });
    }

    return await runPlaywright(profile, playwrightArgs, environment);
  } finally {
    try {
      await oidcMock?.stop();
    } finally {
      try {
        await s3Mock?.stop();
      } finally {
        await rm(testDataDirectory, { recursive: true, force: true });
      }
    }
  }
}

async function runSuite(name: SuiteName, playwrightArgs: string[], artifactRunDirectory: string): Promise<number> {
  const profile = suiteProfiles[name];
  const variants = profile.variants
    ?? [
      { label: 'default', auth: {} },
    ];

  for (const variant of variants) {
    const label = profile.variants
      ? ` (${variant.label})`
      : '';
    process.stdout.write(`\nRunning E2E suite "${name}"${label}\n`);
    const authOptions: AuthOptions = {};
    if (profile.auth !== false)
      Object.assign(authOptions, profile.auth, variant.auth);
    const exitCode = await runSuiteVariant(name, profile, authOptions, variant.label, playwrightArgs, artifactRunDirectory);
    if (exitCode !== 0)
      return exitCode;
  }

  return 0;
}

async function main() {
  let options: ReturnType<typeof parseArguments>;
  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(error);
    printUsage();
    process.exitCode = 1;
    return;
  }

  if (options.help) {
    printUsage();
    return;
  }

  let selectedSuites: SuiteName[];
  if (options.suite)
    selectedSuites = [options.suite];
  else if (options.authOnly)
    selectedSuites = authSuiteNames;
  else
    selectedSuites = ['core', ...authSuiteNames];
  const artifactRoot = join(process.cwd(), 'test-results');
  await mkdir(artifactRoot, { recursive: true });
  const artifactRunDirectory = await mkdtemp(join(artifactRoot, 'run-'));
  const failedSuites: SuiteName[] = [];

  for (const name of selectedSuites) {
    try {
      if (await runSuite(name, options.playwrightArgs, artifactRunDirectory) !== 0)
        failedSuites.push(name);
    } catch (error) {
      console.error(`Failed to run E2E suite "${name}":`, error);
      failedSuites.push(name);
    }
  }

  if (failedSuites.length > 0) {
    console.error(`E2E suites failed: ${failedSuites.join(', ')}`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
