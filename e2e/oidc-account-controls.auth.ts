import { expect, test } from '@playwright/test';

test('shows only verification guidance for an unverified OIDC callback', async ({ page }) => {
  await page.goto('/login?error=email_not_verified&verification=sent', { waitUntil: 'networkidle' });

  const alert = page.locator('#main-content').getByRole('alert');
  await expect(alert).toHaveCount(1);
  await expect(alert).toContainText('We sent a verification link.');
  await expect(alert).not.toContainText('Identity-provider sign-in failed.');
  await expect(page.getByText('Linking the identity provider failed. Sign in again and retry.')).toHaveCount(0);
});

test('shows link failure guidance for a marked provider-link callback', async ({ page }) => {
  await page.goto('/instructions?error=oauth_error&linkError=1', { waitUntil: 'networkidle' });

  await expect(page.getByText('Linking the identity provider failed. Sign in again and retry.')).toBeVisible();
});

test('does not offer to link the OIDC provider used to sign in', async ({ page }) => {
  await page.goto('/instructions', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Account menu' }).click();
  const accountMenu = page.getByRole('navigation', { name: 'Account menu' });
  await expect(accountMenu.getByRole('link', { name: 'Create account' })).toHaveAttribute(
    'href',
    '/login?createAccount=1',
  );
  await page.goto('/login?createAccount=1', { waitUntil: 'networkidle' });
  await expect(page).toHaveURL('/login?createAccount=1');

  await page.getByLabel('Display name').fill('OIDC User');
  await page.getByLabel('Username').fill('oidc_user');
  await page.getByLabel('First-account setup token').fill('e2e-bootstrap-token');
  await page.getByRole('button', { name: 'Continue with Test Identity' }).click();

  await expect(page).toHaveURL('/instructions');
  await expect(page.getByRole('button', { name: 'Account menu' })).toContainText('OI');
  await expect(page.getByRole('button', { name: 'Link Test Identity' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('navigation', { name: 'Account menu' }).getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('button', { name: 'Continue with Test Identity' }).click();

  await expect(page).toHaveURL('/instructions');
  await expect(page.getByRole('button', { name: 'Account menu' })).toContainText('OI');
  await expect(page.getByRole('button', { name: 'Link Test Identity' })).toHaveCount(0);
});
