import { expect, test } from '@playwright/test';

test('hydrates the landing page consistently for a signed-in user', async ({ page }) => {
  const username = process.env.HYDRATION_TEST_USERNAME;
  const password = process.env.HYDRATION_TEST_PASSWORD;
  if (!username || !password) {
    test.skip(true, 'Set hydration test credentials to run this regression check.');
    return;
  }

  const configResponse = await page.request.get('/api/auth/config');
  const config = await configResponse.json() as {
    enabled: boolean;
    usernamePasswordEnabled: boolean;
    oidcProviders: Array<{ providerId: string; name: string }>;
  };
  if (!config.enabled || !config.usernamePasswordEnabled || config.oidcProviders.length === 0) {
    test.skip(true, 'This regression requires username/password auth and at least one OIDC provider.');
    return;
  }

  const hydrationWarnings: string[] = [];
  page.on('console', (message) => {
    if (/Hydration node mismatch|Hydration completed but contains mismatches/i.test(message.text()))
      hydrationWarnings.push(message.text());
  });

  await page.goto('/de/login', { waitUntil: 'networkidle' });
  await page.getByLabel('Benutzername').fill(username);
  await page.getByLabel('Passwort').fill(password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await page.locator('button[popovertarget="account-controls-popover"]').click();
  await expect(page.locator('#account-controls-popover').getByRole('button', { name: 'Abmelden' })).toBeVisible();

  const accountsResponse = await page.request.get('/api/auth/list-accounts');
  const linkedAccounts = await accountsResponse.json() as Array<{ providerId: string }>;
  const linkedProviderIds = new Set(linkedAccounts.map(account => account.providerId));
  const unlinkedProvider = config.oidcProviders.find(provider => !linkedProviderIds.has(provider.providerId));
  if (!unlinkedProvider) {
    test.skip(true, 'The signed-in test user must have an unlinked OIDC provider.');
    return;
  }

  for (const path of ['/', '/de/']) {
    hydrationWarnings.length = 0;
    await page.goto(path, { waitUntil: 'networkidle' });
    await page.locator('button[popovertarget="account-controls-popover"]').click();
    await expect(page.locator('#account-controls-popover').getByRole('button', { name: 'Abmelden' })).toBeVisible();
    await expect(page.getByRole('button').filter({ hasText: unlinkedProvider.name })).toBeVisible();
    expect(hydrationWarnings).toEqual([]);
  }
});
