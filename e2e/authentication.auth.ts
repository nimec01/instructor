import { expect, test } from '@playwright/test';

test('bootstraps the first administrator and supports username sign-in and sign-out', async ({ page }) => {
  const username = `e2e_user_${Date.now()}`;
  const email = `${username}@example.test`;
  const password = 'a-safe-e2e-password';

  await page.goto('/register', { waitUntil: 'networkidle' });
  await page.getByLabel('First-account setup token').fill('e2e-bootstrap-token');
  await page.getByLabel('Display name').fill('E2E Administrator');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Repeat password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL('/instructions');

  const firstSessionResponse = await page.request.get('/api/auth/get-session');
  await expect(firstSessionResponse).toBeOK();
  await expect.poll(async () => {
    const response = await page.request.get('/api/auth/get-session');
    const session = await response.json() as { user?: { role?: string } } | null;
    return session?.user?.role;
  }).toBe('admin');

  const registrationResponse = await page.request.post('/api/auth/sign-up/email', {
    data: {
      username: 'second_user',
      email: 'second@example.test',
      name: 'Second User',
      password,
    },
  });
  expect(registrationResponse.status()).toBe(403);

  await page.locator('button[popovertarget="account-controls-popover"]').click();
  await page.locator('#account-controls-popover')
    .getByRole('button', { name: 'Sign out' })
    .click();
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/instructions');
  await expect(page.locator('button[popovertarget="account-controls-popover"]')).toContainText(username.slice(0, 2).toUpperCase());
});
