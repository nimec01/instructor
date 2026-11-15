import { expect, test } from '@playwright/test';

test('redirects account settings to the instructions page when authentication is disabled', async ({ page }) => {
  await page.goto('/account');

  await expect(page).toHaveURL('/instructions');
});
