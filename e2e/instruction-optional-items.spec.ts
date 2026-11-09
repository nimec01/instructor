import { expect, test } from '@playwright/test';

test('authors and edits optional tools and ingredients', async ({ page }) => {
  const suffix = Date.now();
  const name = `E2E Optional Items ${suffix}`;
  let instructionId: string | undefined;

  try {
    await page.goto('/instruction/new', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Recipe template' }).click();
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Add tool' }).click();
    await page.getByRole('button', { name: 'Add tool' }).click();
    await page.getByRole('textbox', { name: 'Tool 1', exact: true }).fill('Pot');
    await page.getByRole('textbox', { name: 'Tool 2', exact: true }).fill('Scale');
    await page.getByRole('checkbox', { name: 'Optional tool 2', exact: true }).check();
    await page.getByRole('button', { name: 'Add ingredient' }).click();
    await page.getByRole('button', { name: 'Add ingredient' }).click();
    await page.getByRole('textbox', { name: 'Ingredient 1', exact: true }).fill('Pasta');
    await page.getByRole('textbox', { name: 'Ingredient 2', exact: true }).fill('Parmesan');
    await page.getByRole('checkbox', { name: 'Optional ingredient 2', exact: true }).check();
    await page.getByLabel('Text').nth(0).fill('Boil water');
    await page.getByLabel('Text').nth(1).fill('Cook pasta');

    const createResponsePromise = page.waitForResponse(response =>
      response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/api/instructions',
    );
    await page.getByRole('button', { name: 'Save' }).click();
    const createResponse = await createResponsePromise;
    expect(createResponse.ok()).toBeTruthy();
    instructionId = (await createResponse.json() as { id: string }).id;

    await page.goto(`/instruction/${instructionId}/edit`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('checkbox', { name: 'Optional tool 2', exact: true })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Optional ingredient 2', exact: true })).toBeChecked();

    await page.getByRole('checkbox', { name: 'Optional tool 2', exact: true }).uncheck();
    await page.getByRole('checkbox', { name: 'Optional ingredient 2', exact: true }).uncheck();
    await page.getByRole('button', { name: 'Save' }).click();

    await page.goto(`/instruction/${instructionId}/edit`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('checkbox', { name: 'Optional tool 2', exact: true })).not.toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Optional ingredient 2', exact: true })).not.toBeChecked();
  } finally {
    if (instructionId)
      await page.request.delete(`/api/instructions/${instructionId}`);
  }
});

test('allows skipping optional items and requires required items to be resolved', async ({ page }) => {
  const suffix = Date.now();
  const name = `E2E Optional Pre-check ${suffix}`;
  const requiredTool = `required-tool-${suffix}`;
  const optionalTool = `optional-tool-${suffix}`;
  const requiredIngredient = `required-ingredient-${suffix}`;
  const optionalIngredient = `optional-ingredient-${suffix}`;
  const response = await page.request.post('/api/instructions', {
    data: {
      yaml: `name: ${name}
type: recipe
tools:
  - ${requiredTool}
  - name: ${optionalTool}
    optional: true
ingredients:
  - ${requiredIngredient}
  - name: ${optionalIngredient}
    optional: true
steps:
  - id: prepare
    text: Prepare the recipe
`,
    },
  });
  expect(response.ok()).toBeTruthy();
  const instruction = await response.json() as { id: string };

  try {
    await page.goto(`/instruction/${instruction.id}`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Optional', { exact: true })).toHaveCount(2);
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByText('Please confirm or mark as missing all required items before starting.')).toBeVisible();

    await page.getByRole('button', { name: 'Skip optional' }).first().click();
    await page.getByRole('button', { name: 'Skip optional' }).first().click();
    await expect(page.getByText('Skipped', { exact: true })).toHaveCount(2);
    await page.getByRole('checkbox', { name: requiredTool, exact: true }).check();
    await page.getByRole('button', { name: 'Mark missing' }).nth(1).click();

    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('heading', { name: 'Prepare the recipe' })).toBeVisible();
  } finally {
    await page.request.delete(`/api/instructions/${instruction.id}`);
  }
});
