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

    await expect(page).toHaveURL('/instructions');
    await expect(page.getByRole('heading', { name, exact: true })).toHaveCount(0);
  } finally {
    await page.request.delete(`/api/instructions/${instruction.id}`);
  }
});

test('warns about references and explains a deleted nested instruction in playback', async ({ page }) => {
  const childResponse = await page.request.post('/api/instructions', {
    data: {
      yaml: 'name: Referenced child\nsteps:\n  - text: Child step\n',
      allowReference: true,
    },
  });
  expect(childResponse.ok()).toBeTruthy();
  const child = await childResponse.json() as { id: string };
  const parentResponse = await page.request.post('/api/instructions', {
    data: {
      yaml: `name: Referring parent
steps:
  - text: Start child
    instruction: ${child.id}
`,
    },
  });
  expect(parentResponse.ok()).toBeTruthy();
  const parent = await parentResponse.json() as { id: string };

  try {
    await page.goto(`/instruction/${child.id}/edit`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Delete' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Other instructions reference this instruction. They will remain, but the nested instruction will no longer be available.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Delete' }).click();

    await expect(page).toHaveURL('/instructions');
    await page.goto(`/instruction/${parent.id}`);
    await expect(page.getByText('A nested instruction has been deleted.')).toBeVisible();
  } finally {
    await page.request.delete(`/api/instructions/${parent.id}`);
  }
});
