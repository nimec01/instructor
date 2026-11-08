import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

async function createInstruction(page: Page, name: string) {
  const response = await page.request.post('/api/instructions', {
    data: {
      yaml: `name: ${name}
steps:
  - text: Test step
`,
    },
  });
  expect(response.ok()).toBeTruthy();
  return await response.json() as { id: string };
}

test('keeps an instruction when deletion is canceled', async ({ page }) => {
  const name = `Delete Cancel Test ${Date.now()}`;
  const instruction = await createInstruction(page, name);

  try {
    await page.goto(`/instruction/${instruction.id}/edit`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Delete' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();

    await page.goto('/');
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  } finally {
    await page.request.delete(`/api/instructions/${instruction.id}`);
  }
});

test('removes an instruction from the overview after deletion is confirmed', async ({ page }) => {
  const name = `Delete Confirm Test ${Date.now()}`;
  const instruction = await createInstruction(page, name);

  try {
    await page.goto(`/instruction/${instruction.id}/edit`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Delete' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Delete' }).click();

    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { name, exact: true })).toHaveCount(0);
  } finally {
    await page.request.delete(`/api/instructions/${instruction.id}`);
  }
});
