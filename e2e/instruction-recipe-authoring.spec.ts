import { expect, test } from '@playwright/test';

test('creates a recipe from its template and retains ingredient edits after reload', async ({ page }) => {
  const suffix = Date.now();
  const name = `E2E Recipe Authoring ${suffix}`;
  const originalIngredients = `1 onion ${suffix}, 2 tomatoes ${suffix}`;
  const updatedIngredients = `1 shallot ${suffix}, 3 tomatoes ${suffix}`;
  let instructionId: string | undefined;

  try {
    await page.goto('/instruction/new', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Recipe template' }).click();
    await expect(page.getByLabel('Type')).toHaveValue('recipe');
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('Ingredients').fill(originalIngredients);
    await page.getByLabel('Text').nth(0).fill('Prepare the ingredients');
    await page.getByLabel('Text').nth(1).fill('Cook the recipe');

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
    await expect(page.getByLabel('Type')).toHaveValue('recipe');
    await expect(page.getByLabel('Ingredients')).toHaveValue(originalIngredients);

    await page.getByLabel('Ingredients').fill(updatedIngredients);
    const updateResponsePromise = page.waitForResponse(response =>
      response.request().method() === 'PUT'
      && new URL(response.url()).pathname === `/api/instructions/${instructionId}`,
    );
    await page.getByRole('button', { name: 'Save' }).click();
    const updateResponse = await updateResponsePromise;
    expect(updateResponse.ok()).toBeTruthy();
    await expect(page).toHaveURL(new RegExp(`/instruction/${instructionId}$`));

    await page.goto(`/instruction/${instructionId}/edit`, { waitUntil: 'networkidle' });
    await page.reload();
    await expect(page.getByLabel('Type')).toHaveValue('recipe');
    await expect(page.getByLabel('Ingredients')).toHaveValue(updatedIngredients);
  } finally {
    if (instructionId)
      await page.request.delete(`/api/instructions/${instructionId}`);
  }
});
