import { expect, test } from '@playwright/test';

test('imports YAML into structured instruction data and exports generated YAML after reload', async ({ page }) => {
  const suffix = Date.now();
  const name = `E2E YAML Import ${suffix}`;
  let instructionId: string | undefined;

  try {
    await page.goto('/instruction/new', { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: 'YAML' }).click();
    await page.locator('#instruction-yaml').fill(`# Keep this comment out of storage
name: ${name}
type: recipe
ingredients:
  - onions
steps:
  - id: first
    text: Prepare ingredients
  - id: second
    text: Cook dinner
`);

    const createResponsePromise = page.waitForResponse(response =>
      response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/api/instructions',
    );
    await page.getByRole('button', { name: 'Save' }).click();
    const createResponse = await createResponsePromise;
    expect(createResponse.ok()).toBeTruthy();
    const created = await createResponse.json() as { id: string; yaml: string };
    instructionId = created.id;
    expect(created.yaml).not.toContain('Keep this comment out of storage');

    await page.goto(`/instruction/${instructionId}/edit`, { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: 'YAML' }).click();
    const exportedYaml = await page.locator('#instruction-yaml').inputValue();
    expect(exportedYaml).not.toContain('Keep this comment out of storage');
    expect(exportedYaml).toContain('text: Prepare ingredients');
    expect(exportedYaml).toContain('text: Cook dinner');
    expect(exportedYaml.indexOf('text: Prepare ingredients')).toBeLessThan(exportedYaml.indexOf('text: Cook dinner'));
    expect(exportedYaml).toContain('  - onions');
  } finally {
    if (instructionId)
      await page.request.delete(`/api/instructions/${instructionId}`);
  }
});
