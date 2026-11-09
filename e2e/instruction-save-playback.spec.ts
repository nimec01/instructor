import { expect, test } from '@playwright/test';

test('creates an instruction in the editor and retains its values after reload', async ({ page }) => {
  const suffix = Date.now();
  const name = `E2E Created Instruction ${suffix}`;
  const tag = `e2e-${suffix}`;
  const tool = `test-spatula-${suffix}`;
  let instructionId: string | undefined;

  try {
    await page.goto('/instruction/new', { waitUntil: 'networkidle' });
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('Tags').fill(tag);
    await page.getByRole('button', { name: 'Add tool' }).click();
    await page.getByRole('textbox', { name: 'Tool 1', exact: true }).fill(tool);
    await page.getByLabel('Text').fill('Stir the test mixture');
    await page.getByRole('button', { name: 'Add duration' }).click();
    await page.getByLabel('Duration', { exact: true }).fill('2m');
    const saveResponsePromise = page.waitForResponse(response =>
      response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/api/instructions',
    );
    await page.getByRole('button', { name: 'Save' }).click();
    const saveResponse = await saveResponsePromise;
    expect(saveResponse.ok()).toBeTruthy();
    instructionId = (await saveResponse.json() as { id: string }).id;
    await expect(page).toHaveURL(new RegExp(`/instruction/${instructionId}$`));

    await page.goto(`/instruction/${instructionId}/edit`, { waitUntil: 'networkidle' });
    await page.reload();

    await expect(page.getByLabel('Name')).toHaveValue(name);
    await expect(page.getByLabel('Tags')).toHaveValue(tag);
    await expect(page.getByRole('textbox', { name: 'Tool 1', exact: true })).toHaveValue(tool);
    await expect(page.getByLabel('Text')).toHaveValue('Stir the test mixture');
    await expect(page.getByLabel('Duration', { exact: true })).toHaveValue('2m');
  } finally {
    if (instructionId)
      await page.request.delete(`/api/instructions/${instructionId}`);
  }
});

test('edits an API-seeded instruction and retains the changes after reload', async ({ page }) => {
  const suffix = Date.now();
  const originalName = `E2E Seeded Instruction ${suffix}`;
  const updatedName = `E2E Edited Instruction ${suffix}`;
  const originalStep = `Original step ${suffix}`;
  const updatedStep = `Updated step ${suffix}`;
  const response = await page.request.post('/api/instructions', {
    data: {
      yaml: `name: ${originalName}
tags:
  - seeded-${suffix}
tools:
  - test-tool-${suffix}
steps:
  - id: seeded-step
    text: ${originalStep}
`,
    },
  });
  expect(response.ok()).toBeTruthy();
  const instruction = await response.json() as { id: string };

  try {
    await page.goto(`/instruction/${instruction.id}/edit`, { waitUntil: 'networkidle' });
    await page.getByLabel('Name').fill(updatedName);
    await page.getByLabel('Text').fill(updatedStep);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page).toHaveURL(new RegExp(`/instruction/${instruction.id}$`));

    await page.goto(`/instruction/${instruction.id}/edit`, { waitUntil: 'networkidle' });
    await page.reload();

    await expect(page.getByLabel('Name')).toHaveValue(updatedName);
    await expect(page.getByLabel('Tags')).toHaveValue(`seeded-${suffix}`);
    await expect(page.getByRole('textbox', { name: 'Tool 1', exact: true })).toHaveValue(`test-tool-${suffix}`);
    await expect(page.getByLabel('Text')).toHaveValue(updatedStep);
  } finally {
    await page.request.delete(`/api/instructions/${instruction.id}`);
  }
});

test('plays a generic instruction with a timer and a skippable optional step', async ({ page }) => {
  const suffix = Date.now();
  const name = `E2E Generic Playback ${suffix}`;
  const response = await page.request.post('/api/instructions', {
    data: {
      yaml: `name: ${name}
steps:
  - id: simmer
    text: Wait for sauce to simmer
    duration: 2m
  - id: taste
    text: Taste and adjust seasoning
    optional: true
  - id: serve
    text: Serve the meal
`,
    },
  });
  expect(response.ok()).toBeTruthy();
  const instruction = await response.json() as { id: string };

  try {
    await page.goto(`/instruction/${instruction.id}`, { waitUntil: 'networkidle' });
    await expect(page.getByText('No tools or ingredients required.')).toBeVisible();
    await page.getByRole('button', { name: 'Start' }).click();

    await expect(page.getByRole('heading', { name: 'Wait for sauce to simmer' })).toBeVisible();
    await expect(page.getByText(/^\d+m\d+s$/)).toBeVisible();
    await page.getByRole('button', { name: 'Complete step' }).click();

    await expect(page.getByRole('heading', { name: 'Taste and adjust seasoning' })).toBeVisible();
    await expect(page.getByText('Optional', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Skip' }).click();

    await expect(page.getByRole('heading', { name: 'Serve the meal' })).toBeVisible();
    await page.getByRole('button', { name: 'Complete step' }).click();
    await expect(page.getByText(/All steps completed in/)).toBeVisible();
  } finally {
    await page.request.delete(`/api/instructions/${instruction.id}`);
  }
});

test('plays a recipe after its ingredients and tools are confirmed', async ({ page }) => {
  const suffix = Date.now();
  const name = `E2E Recipe Playback ${suffix}`;
  const onion = `onions-${suffix}`;
  const pan = `pan-${suffix}`;
  const response = await page.request.post('/api/instructions', {
    data: {
      yaml: `name: ${name}
type: recipe
ingredients:
  - ${onion}
tools:
  - ${pan}
steps:
  - id: saute
    text: Sauté the onions
`,
    },
  });
  expect(response.ok()).toBeTruthy();
  const instruction = await response.json() as { id: string };

  try {
    await page.goto(`/instruction/${instruction.id}`, { waitUntil: 'networkidle' });
    await expect(page.getByText(onion, { exact: true })).toBeVisible();
    await expect(page.getByText(pan, { exact: true })).toBeVisible();
    await page.getByRole('checkbox').nth(0).check();
    await page.getByRole('checkbox').nth(1).check();
    await page.getByRole('button', { name: 'Start' }).click();

    await expect(page.getByRole('heading', { name: 'Sauté the onions' })).toBeVisible();
    await page.getByRole('button', { name: 'Complete step' }).click();
    await expect(page.getByText(/All steps completed in/)).toBeVisible();
  } finally {
    await page.request.delete(`/api/instructions/${instruction.id}`);
  }
});
