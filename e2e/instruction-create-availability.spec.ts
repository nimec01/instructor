import { expect, test } from '@playwright/test';

test('shows the create Instruction link in account-free mode', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('main').getByRole('link', { name: 'Create Instruction' })).toBeVisible();
});
