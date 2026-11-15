import { spawnSync } from 'node:child_process';
import { expect, test } from '@playwright/test';

test('rejects contradictory authentication settings during startup', () => {
  const result = spawnSync('pnpm', [
    'exec',
    'nuxt',
    'dev',
    '--host',
    '127.0.0.1',
    '--port',
    '3101',
  ], {
    encoding: 'utf8',
    env: {
      ...process.env,
      NUXT_AUTH_REQUIRED: 'true',
      NUXT_AUTH_ENABLED: 'false',
    },
  });

  expect(result.error).toBeUndefined();
  expect(result.status).not.toBe(0);
  expect(`${result.stdout}\n${result.stderr}`).toContain(
    'NUXT_AUTH_REQUIRED=true requires NUXT_AUTH_ENABLED=true.',
  );
});

test('requires authentication for application requests while preserving login and bootstrap paths', async ({ browser }) => {
  const context = await browser.newContext();

  try {
    const page = await context.newPage();
    const authConfigResponse = await context.request.get('/api/auth/config');
    expect(authConfigResponse.status()).toBe(200);
    expect(await authConfigResponse.json()).toMatchObject({
      enabled: true,
      required: true,
    });

    const pageResponse = await context.request.get('/', { maxRedirects: 0 });
    expect(pageResponse.status()).toBe(302);
    expect(pageResponse.headers().location).toBe('/login');

    expect((await context.request.get('/api/instructions')).status()).toBe(401);
    expect((await context.request.post('/api/instructions', {
      data: { yaml: 'name: Anonymous Instruction\nsteps:\n' },
    })).status()).toBe(401);
    expect((await context.request.post('/api/instructions/test/media-urls', {
      data: { media: [] },
    })).status()).toBe(401);

    expect((await context.request.get('/api/auth/get-session')).status()).toBe(200);
    expect((await context.request.get('/api/auth/callback/test')).status()).not.toBe(401);
    expect((await context.request.get('/register')).status()).toBe(200);

    await page.goto('/login');
    await page.getByRole('link', { name: 'Back' }).click();
    await expect(page).toHaveURL('/login');

    const bootstrapResponse = await context.request.post('/api/auth/sign-up/email', {
      headers: { origin: 'http://localhost:3000' },
      data: {
        bootstrapToken: 'e2e-bootstrap-token',
        email: 'gate-admin@example.test',
        name: 'Gate Administrator',
        password: 'a-safe-e2e-password',
        username: 'gate_admin',
      },
    });
    expect(bootstrapResponse.status(), await bootstrapResponse.text()).toBe(200);

    expect(await (await context.request.get('/api/auth/get-session')).json()).toMatchObject({
      user: { username: 'gate_admin' },
    });
    const overviewResponse = await context.request.get('/', { maxRedirects: 0 });
    expect(overviewResponse.status()).toBe(302);
    expect(overviewResponse.headers().location).toBe('/instructions');
    expect((await context.request.get('/api/instructions')).status()).toBe(200);
  } finally {
    await context.close();
  }
});
