import { expect, test } from '@playwright/test';

test('redirects verification confirmations when authentication is disabled', async ({ page }) => {
  await page.goto('/de/verify-email?verified=1');

  await expect(page).toHaveURL(/\/de\/instructions$/);
});

test('redirects verification errors when authentication is disabled', async ({ page }) => {
  await page.goto('/verify-email?verified=1&error=TOKEN_EXPIRED');

  await expect(page).toHaveURL('/instructions');
});
