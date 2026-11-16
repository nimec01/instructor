import { spawn } from 'node:child_process';

const authE2eScripts = [
  'run-auth-e2e.ts',
  'run-oidc-account-controls-e2e.ts',
  'run-account-settings-e2e.ts',
  'run-ownership-e2e.ts',
  'run-auth-gate-e2e.ts',
  'run-auth-page-redirects-e2e.ts',
  'run-account-menu-e2e.ts',
  'run-sharing-groups-e2e.ts',
  'run-instruction-sharing-e2e.ts',
  'run-instruction-group-sharing-e2e.ts',
  'run-instruction-sharing-gate-e2e.ts',
  'run-admin-settings-e2e.ts',
  'run-user-lifecycle-e2e.ts',
];

const authOnly = process.argv.includes('--auth-only');
const forwardedArgs = process.argv.slice(2).filter(argument => argument !== '--auth-only');
const e2eScripts = authOnly
  ? authE2eScripts
  : [
      'run-e2e.ts',
      ...authE2eScripts,
    ];

async function runScript(script: string, args: string[]) {
  return new Promise<boolean>((resolve) => {
    const child = spawn(
      'pnpm',
      [
        'exec',
        'tsx',
        `e2e/${script}`,
        ...args,
      ],
      { stdio: 'inherit' },
    );

    child.once('error', (error) => {
      console.error(`Failed to start ${script}:`, error);
      resolve(false);
    });
    child.once('exit', (code) => {
      resolve(code === 0);
    });
  });
}

async function runAllE2e() {
  const failedScripts: string[] = [];

  for (const script of e2eScripts) {
    let args: string[] = [];
    if (script === 'run-e2e.ts')
      args = forwardedArgs;
    if (!await runScript(script, args))
      failedScripts.push(script);
  }

  if (failedScripts.length > 0) {
    console.error(`E2E suites failed: ${failedScripts.join(', ')}`);
    process.exitCode = 1;
  }
}

runAllE2e().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
