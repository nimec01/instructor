import { expect, test } from '@playwright/test';

test('returns signed-out account visits after sign-in and keeps account management available', async ({ page }) => {
  await page.goto('/account', { waitUntil: 'networkidle' });

  const signInUrl = new URL(page.url());
  expect(signInUrl.pathname).toBe('/login');
  expect(signInUrl.searchParams.get('redirectTo')).toBe('/account');
  await page.getByRole('button', { name: 'Account menu' }).click();
  const accountMenu = page.getByRole('navigation', { name: 'Account menu' });
  await expect(accountMenu.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await expect(accountMenu.getByRole('link', { name: 'Create account' })).toBeVisible();
  const oidcForm = page.locator('form').filter({
    has: page.getByRole('button', { name: 'Continue with Test Identity' }),
  });
  await oidcForm.getByLabel('Display name').fill('Account Settings User');
  await oidcForm.getByLabel('Username').fill('account_settings_user');
  await oidcForm.getByLabel('First-account setup token').fill('e2e-bootstrap-token');
  await oidcForm.getByRole('button', { name: 'Continue with Test Identity' }).click();

  await expect(page).toHaveURL('/account');
  await expect(page.getByRole('heading', { name: 'Account settings' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Link Secondary Identity' })).toBeVisible();
  await page.getByRole('button', { name: 'Account menu' }).click();
  await expect(page.getByRole('navigation', { name: 'Account menu' }).getByRole('button', { name: 'Sign out' })).toBeVisible();

  await page.getByRole('button', { name: 'Erase my account' }).click();
  const warning = page.getByRole('alert').filter({ hasText: 'Permanently delete your account?' });
  await expect(warning).toContainText('This cannot be undone.');
  await expect(warning.getByRole('button', { name: 'Permanently erase my account' })).toBeVisible();
  await warning.getByRole('button', { name: 'Cancel' }).click();
  await expect(warning).toHaveCount(0);

  await page.goto('/instructions');
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('navigation', { name: 'Account menu' }).getByRole('link', { name: 'Account settings' }).click();
  await expect(page).toHaveURL('/account');
  await page.getByRole('button', { name: 'Erase my account' }).click();
  const confirmation = page.getByRole('alert').filter({ hasText: 'Permanently delete your account?' });
  await confirmation.getByRole('button', { name: 'Permanently erase my account' }).click();
  await expect(page).toHaveURL(/\/login$/);
});
