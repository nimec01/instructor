import { expect, test } from '@playwright/test';

test('keeps authentication pages and verification results available to signed-out users when auth is enabled', async ({ browser }) => {
  const anonymousContext = await browser.newContext();

  try {
    for (const path of [
      '/login',
      '/register',
      '/de/login',
      '/de/register',
    ]) {
      const response = await anonymousContext.request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(200);
    }

    const verificationResponse = await anonymousContext.request.get('/de/verify-email?verified=1', {
      maxRedirects: 0,
    });
    expect(verificationResponse.status()).toBe(200);
  } finally {
    await anonymousContext.close();
  }
});

test('shows successful verification results when authentication is enabled', async ({ page }) => {
  await page.goto('/de/verify-email?verified=1');

  await expect(page.getByRole('heading', { name: 'E-Mail-Adresse bestätigen' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Ihre E-Mail-Adresse wurde bestätigt. Sie können sich jetzt anmelden.');
  await expect(page.locator('#main-content').getByRole('link', { name: 'Anmelden' })).toHaveAttribute('href', '/de/login');
});

test('shows verification errors when authentication is enabled', async ({ page }) => {
  await page.goto('/verify-email?verified=1&error=TOKEN_EXPIRED');

  await expect(page.getByRole('heading', { name: 'Email verification' })).toBeVisible();
  await expect(page.locator('#main-content').getByRole('alert')).toContainText('This verification link is invalid or has expired.');
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.locator('#main-content').getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
});

test('redirects signed-in users from authentication pages', async ({ browser }) => {
  const context = await browser.newContext();

  try {
    const page = await context.newPage();
    const hydrationWarnings: string[] = [];
    page.on('console', (message) => {
      if (/Hydration node mismatch|Hydration completed but contains mismatches/i.test(message.text()))
        hydrationWarnings.push(message.text());
    });

    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.getByLabel('First-account setup token').fill('e2e-bootstrap-token');
    await page.getByLabel('Display name').fill('Redirect Test Administrator');
    await page.getByLabel('Username').fill('redirect_admin');
    await page.getByLabel('Email').fill('redirect-admin@example.test');
    await page.getByLabel('Password', { exact: true }).fill('a-safe-e2e-password');
    await page.getByLabel('Repeat password').fill('a-safe-e2e-password');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL('/instructions');

    await page.goBack();
    await expect(page).toHaveURL('/instructions');

    for (const [path, landingPath] of [
      ['/login', '/instructions'],
      ['/register', '/instructions'],
      ['/de/login', '/de/instructions'],
      ['/de/register', '/de/instructions'],
    ] as const) {
      const response = await context.request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(302);
      expect(response.headers().location, path).toBe(landingPath);

      await page.goto(path, { waitUntil: 'networkidle' });
      await expect(page).toHaveURL(landingPath);
    }
    expect(hydrationWarnings).toEqual([]);

    await page.getByRole('button', { name: /Account menu|Kontomenü/ }).click();
    await page.getByRole('navigation', { name: /Account menu|Kontomenü/ })
      .getByRole('button', { name: /Sign out|Abmelden/ })
      .click();
    await expect(page).toHaveURL(/\/(?:de\/)?login$/);
    await page.locator('input[name="username"]').fill('redirect_admin');
    await page.locator('input[name="password"]').fill('a-safe-e2e-password');
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/(?:de\/)?instructions$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/(?:de\/)?instructions$/);
    expect(hydrationWarnings).toEqual([]);
  } finally {
    await context.close();
  }
});
