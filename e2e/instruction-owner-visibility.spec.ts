import { expect, test } from '@playwright/test';

test('account-free installations expose saved instructions to anonymous visitors', async ({ browser, page }) => {
  const name = `Account-Free Instruction ${Date.now()}`;
  let instructionId: string | undefined;
  const visitor = await browser.newPage();

  try {
    await page.goto('/instruction/new', { waitUntil: 'networkidle' });
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('Text').fill('Visible to every visitor');

    const createResponsePromise = page.waitForResponse(response =>
      response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/api/instructions',
    );
    await page.getByRole('button', { name: 'Save' }).click();
    const createResponse = await createResponsePromise;
    expect(createResponse.ok()).toBeTruthy();
    instructionId = (await createResponse.json() as { id: string }).id;

    await expect.poll(async () => {
      const listResponse = await visitor.request.get('/api/instructions');
      const records = await listResponse.json() as Array<{ id: string }>;
      return records.some(record => record.id === instructionId);
    }).toBe(true);

    expect((await visitor.request.get(`/api/instructions/${instructionId}`)).status()).toBe(200);
    expect((await visitor.request.put(`/api/instructions/${instructionId}`, {
      data: { yaml: `name: ${name}\nsteps:\n  - text: Updated by any visitor\n` },
    })).status()).toBe(200);
    expect((await visitor.request.delete(`/api/instructions/${instructionId}`)).status()).toBe(204);
  } finally {
    if (instructionId)
      await page.request.delete(`/api/instructions/${instructionId}`);
    await visitor.close();
  }
});
