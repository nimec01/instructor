import { expect, test } from '@playwright/test';

test('creates, edits, and plays the same generic instruction', async ({ page }) => {
  const suffix = Date.now();
  const name = `E2E Create Edit Play ${suffix}`;
  const originalStep = `Original step ${suffix}`;
  const editedStep = `Edited step ${suffix}`;
  let instructionId: string | undefined;

  try {
    await page.goto('/instruction/new', { waitUntil: 'networkidle' });
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('Text').fill(originalStep);

    const createResponsePromise = page.waitForResponse(response =>
      response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/api/instructions',
    );
    await page.getByRole('button', { name: 'Save' }).click();
    const createResponse = await createResponsePromise;
    expect(createResponse.ok()).toBeTruthy();
    instructionId = (await createResponse.json() as { id: string }).id;
    await expect(page).toHaveURL(new RegExp(`/instruction/${instructionId}$`));

    await page.goto(`/instruction/${instructionId}/edit`, { waitUntil: 'networkidle' });
    await page.getByLabel('Text').fill(editedStep);
    const updateResponsePromise = page.waitForResponse(response =>
      response.request().method() === 'PUT'
      && new URL(response.url()).pathname === `/api/instructions/${instructionId}`,
    );
    await page.getByRole('button', { name: 'Save' }).click();
    const updateResponse = await updateResponsePromise;
    expect(updateResponse.ok()).toBeTruthy();
    await expect(page).toHaveURL(new RegExp(`/instruction/${instructionId}$`));

    await page.goto(`/instruction/${instructionId}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('heading', { name: editedStep })).toBeVisible();
    await expect(page.getByRole('heading', { name: originalStep })).toHaveCount(0);
  } finally {
    if (instructionId)
      await page.request.delete(`/api/instructions/${instructionId}`);
  }
});

test('shows the current step timer in the browser title', async ({ page }) => {
  const suffix = Date.now();
  const name = `E2E Step Timer Title ${suffix}`;
  const response = await page.request.post('/api/instructions', {
    data: {
      yaml: `name: ${name}
steps:
  - id: wait
    text: Wait for the timer
    duration: 30s
`,
    },
  });
  expect(response.ok()).toBeTruthy();
  const instruction = await response.json() as { id: string };

  try {
    await page.goto(`/instruction/${instruction.id}`, { waitUntil: 'networkidle' });
    await expect(page).toHaveTitle(name);
    await page.getByRole('button', { name: 'Start' }).click();

    await expect(page.getByText('30s', { exact: true })).toBeVisible();
    await expect(page.getByText('29s', { exact: true })).toBeVisible({ timeout: 4000 });
    await expect(page).toHaveTitle(`29s - ${name}`, { timeout: 2000 });
  } finally {
    await page.request.delete(`/api/instructions/${instruction.id}`);
  }
});
