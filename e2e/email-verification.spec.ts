import { expect, test } from '@playwright/test';

test('shows a localized confirmation and sign-in path after verification', async ({ page }) => {
  await page.goto('/de/verify-email?verified=1');

  await expect(page.getByRole('heading', { name: 'E-Mail-Adresse bestätigen' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Ihre E-Mail-Adresse wurde bestätigt. Sie können sich jetzt anmelden.');
  await expect(page.locator('#main-content').getByRole('link', { name: 'Anmelden' })).toHaveAttribute('href', '/de/login');
});

test('shows guidance instead of success for an expired verification link', async ({ page }) => {
  await page.goto('/verify-email?verified=1&error=TOKEN_EXPIRED');

  await expect(page.getByRole('heading', { name: 'Email verification' })).toBeVisible();
  await expect(page.locator('#main-content').getByRole('alert')).toContainText('This verification link is invalid or has expired.');
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.locator('#main-content').getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
});
