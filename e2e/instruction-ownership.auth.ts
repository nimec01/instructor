import { expect, test } from '@playwright/test';

test('hides Instruction creation from signed-out visitors and prompts on direct access', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'New Instruction' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Create Instruction' })).toHaveCount(0);

  await page.goto('/instruction/new');
  const signInPrompt = page.getByRole('alert');
  await expect(signInPrompt).toContainText('Sign in to create an Instruction.');
  await expect(signInPrompt.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0);
  await expect(page.getByLabel('Name')).toHaveCount(0);
});

test('only an instruction owner can list, read, edit, or delete a private instruction', async ({ browser, page }) => {
  const suffix = Date.now();
  const password = 'a-safe-e2e-password';
  const instructionName = `Private Instruction ${suffix}`;
  const originalStep = `Original private step ${suffix}`;
  const editedStep = `Edited private step ${suffix}`;
  const adminContext = await browser.newContext();
  const otherUserContext = await browser.newContext();
  const anonymousContext = await browser.newContext();
  let instructionId: string | undefined;

  try {
    const adminSignup = await adminContext.request.post('/api/auth/sign-up/email', {
      data: {
        bootstrapToken: 'e2e-bootstrap-token',
        email: `admin_${suffix}@example.test`,
        name: 'Instance Administrator',
        password,
        username: `admin_${suffix}`,
      },
    });
    expect(adminSignup.status(), await adminSignup.text()).toBe(200);
    expect((await adminContext.request.get('/api/instructions/legacy-instruction')).status()).toBe(404);
    expect(await (await adminContext.request.get('/api/instructions')).text()).not.toContain('Legacy Instruction');

    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.getByLabel('Display name').fill('Instruction Owner');
    await page.getByLabel('Username').fill(`owner_${suffix}`);
    await page.getByLabel('Email').fill(`owner_${suffix}@example.test`);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Repeat password').fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL('/instructions');

    const otherSignup = await otherUserContext.request.post('/api/auth/sign-up/email', {
      data: {
        email: `other_${suffix}@example.test`,
        name: 'Other User',
        password,
        username: `other_${suffix}`,
      },
    });
    expect(otherSignup.status(), await otherSignup.text()).toBe(200);

    await page.goto('/instruction/new', { waitUntil: 'networkidle' });
    await expect(page.getByRole('checkbox', { name: 'Allow others to reference this instruction' })).toHaveCount(0);
    await page.getByLabel('Name').fill(instructionName);
    await page.getByLabel('Text').fill(originalStep);

    const createResponsePromise = page.waitForResponse(response =>
      response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/api/instructions',
    );
    await page.getByRole('button', { name: 'Save' }).click();
    const createResponse = await createResponsePromise;
    expect(createResponse.ok()).toBeTruthy();
    instructionId = (await createResponse.json() as { id: string }).id;

    const ownerList = await page.request.get('/api/instructions');
    expect(ownerList.status()).toBe(200);
    expect((await ownerList.json() as Array<{ id: string }>).map(record => record.id)).toContain(instructionId);

    for (const context of [adminContext, otherUserContext, anonymousContext]) {
      const listResponse = await context.request.get('/api/instructions');
      expect(listResponse.status()).toBe(200);
      expect(await listResponse.text()).not.toContain(instructionName);

      expect((await context.request.get(`/api/instructions/${instructionId}`)).status()).toBe(404);
      expect((await context.request.put(`/api/instructions/${instructionId}`, {
        data: { yaml: `name: ${instructionName}\nsteps:\n  - text: Unauthorized edit\n` },
      })).status()).toBe(404);
      expect((await context.request.delete(`/api/instructions/${instructionId}`)).status()).toBe(404);
    }

    expect((await anonymousContext.request.post('/api/instructions', {
      data: { yaml: 'name: Anonymous Instruction\nsteps:\n' },
    })).status()).toBe(401);

    const otherPage = await otherUserContext.newPage();
    await otherPage.goto('/');
    await expect(otherPage.getByText(instructionName, { exact: true })).toHaveCount(0);
    await otherPage.goto(`/instruction/${instructionId}`);
    await expect(otherPage.getByText(instructionName, { exact: true })).toHaveCount(0);

    await expect(page).toHaveURL(new RegExp(`/instruction/${instructionId}$`));
    await page.goto(`/instruction/${instructionId}/edit`, { waitUntil: 'networkidle' });
    await page.getByLabel('Text').fill(editedStep);
    const updateResponsePromise = page.waitForResponse(response =>
      response.request().method() === 'PUT'
      && new URL(response.url()).pathname === `/api/instructions/${instructionId}`,
    );
    await page.getByRole('button', { name: 'Save' }).click();
    expect((await updateResponsePromise).ok()).toBeTruthy();

    const ownerRead = await page.request.get(`/api/instructions/${instructionId}`);
    expect(ownerRead.status()).toBe(200);
    expect((await ownerRead.json() as { yaml: string }).yaml).toContain(editedStep);

    await page.goto(`/instruction/${instructionId}/edit`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Delete' }).click();
    const deleteDialog = page.getByRole('dialog');
    await deleteDialog.getByRole('button', { name: 'Delete' }).click();
    await expect(page).toHaveURL('/instructions');

    expect((await page.request.get(`/api/instructions/${instructionId}`)).status()).toBe(404);
  } finally {
    if (instructionId)
      await page.request.delete(`/api/instructions/${instructionId}`);
    await adminContext.close();
    await otherUserContext.close();
    await anonymousContext.close();
  }
});
