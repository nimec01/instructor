import { expect, test } from '@playwright/test';

test('does not offer to link the OIDC provider used to sign in', async ({ page }) => {
  await page.goto('/login', { waitUntil: 'networkidle' });
  await page.getByLabel('Display name').fill('OIDC User');
  await page.getByLabel('Username').fill('oidc_user');
  await page.getByLabel('First-account setup token').fill('e2e-bootstrap-token');
  await page.getByRole('button', { name: 'Continue with Test Identity' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByText('OIDC User')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Link Test Identity' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('button', { name: 'Continue with Test Identity' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByText('OIDC User')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Link Test Identity' })).toHaveCount(0);
});
