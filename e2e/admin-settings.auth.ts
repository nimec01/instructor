import { expect, test } from '@playwright/test';

async function registerUser(
  context: import('@playwright/test').BrowserContext,
  username: string,
  suffix: number,
  bootstrap: boolean = false,
) {
  const response = await context.request.post('/api/auth/sign-up/email', {
    data: {
      ...(bootstrap && { bootstrapToken: 'e2e-bootstrap-token' }),
      email: `${username}_${suffix}@example.test`,
      name: username,
      password: 'a-safe-e2e-password',
      username: `${username}_${suffix}`,
    },
  });
  expect(response.status(), await response.text()).toBe(200);
  return `${username}_${suffix}`;
}

test('provides an administrator settings hub and redirects non-administrators', async ({ browser }) => {
  const suffix = Date.now();
  const adminContext = await browser.newContext();
  const userContext = await browser.newContext();

  try {
    await registerUser(adminContext, 'hub_admin', suffix, true);
    await registerUser(userContext, 'hub_user', suffix);

    const adminPage = await adminContext.newPage();
    await adminPage.goto('/instructions', { waitUntil: 'networkidle' });
    await adminPage.locator('button[popovertarget="account-controls-popover"]').click();
    await expect(
      adminPage.locator('#account-controls-popover').getByRole('link', { name: 'Administrator settings' }),
    ).toHaveAttribute('href', '/admin');
    await adminPage.goto('/de/instructions', { waitUntil: 'networkidle' });
    await adminPage.locator('button[popovertarget="account-controls-popover"]').click();
    await expect(
      adminPage.locator('#account-controls-popover').getByRole('link', { name: 'Administrator-Einstellungen' }),
    ).toHaveAttribute('href', '/de/admin');

    await adminPage.goto('/admin', { waitUntil: 'networkidle' });
    await expect(adminPage.getByRole('heading', { name: 'Administrator settings' })).toBeVisible();
    await expect(adminPage.getByRole('link', { name: 'User management' })).toHaveAttribute('href', '/admin/users');
    await expect(adminPage.getByRole('link', { name: 'Who can create Sharing Groups' })).toHaveAttribute('href', '/admin/sharing-groups');

    await adminPage.goto('/admin/users', { waitUntil: 'networkidle' });
    await expect(adminPage.getByRole('heading', { name: 'User management' })).toBeVisible();
    await expect(adminPage.locator('#main-content').getByRole('link', { name: 'Administrator settings' })).toHaveAttribute('href', '/admin');
    await adminPage.goto('/admin/sharing-groups', { waitUntil: 'networkidle' });
    await expect(adminPage.getByRole('heading', { name: 'Who can create Sharing Groups' })).toBeVisible();
    await expect(adminPage.locator('#main-content').getByRole('link', { name: 'Administrator settings' })).toHaveAttribute('href', '/admin');

    const userPage = await userContext.newPage();
    for (const [path, destination] of [
      ['/admin', '/instructions'],
      ['/de/admin', '/de/instructions'],
    ] as const) {
      await userPage.goto(path, { waitUntil: 'networkidle' });
      await expect(userPage).toHaveURL(destination);
    }

    await userPage.goto('/admin/users', { waitUntil: 'networkidle' });
    await expect(userPage.getByRole('heading', { name: 'User management' })).toBeVisible();
    await expect(userPage.getByRole('alert')).toContainText('Could not load Users.');
    await userPage.goto('/admin/sharing-groups', { waitUntil: 'networkidle' });
    await expect(userPage.getByRole('heading', { name: 'Who can create Sharing Groups' })).toBeVisible();
    await expect(userPage.getByRole('alert')).toContainText('Could not load Sharing Groups.');
    expect((await userContext.request.get('/api/admin/users')).status()).toBe(403);
    expect((await userContext.request.get('/api/admin/sharing-groups/settings')).status()).toBe(403);
  } finally {
    await adminContext.close();
    await userContext.close();
  }
});
