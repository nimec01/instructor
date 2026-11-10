import type { BrowserContext } from '@playwright/test';
import { expect, test } from '@playwright/test';

async function registerUser(
  context: BrowserContext,
  username: string,
  name: string,
  suffix: number,
): Promise<string> {
  const response = await context.request.post('/api/auth/sign-up/email', {
    data: {
      bootstrapToken: 'e2e-bootstrap-token',
      email: `${username}_${suffix}@example.test`,
      name,
      password: 'a-safe-e2e-password',
      username: `${username}_${suffix}`,
    },
  });
  expect(response.status(), await response.text()).toBe(200);
  const session = await context.request.get('/api/auth/get-session');
  return (await session.json() as { user: { id: string } }).user.id;
}

test('public Instructions are listed for anonymous visitors and remain view-only', async ({ browser }) => {
  const suffix = Date.now();
  const owner = await browser.newContext();
  const registeredUser = await browser.newContext();
  const visitor = await browser.newContext();
  let instructionId: string | undefined;

  try {
    await registerUser(owner, 'sharing_owner', 'Sharing Owner', suffix);
    await registerUser(registeredUser, 'sharing_reader', 'Sharing Reader', suffix);
    const created = await owner.request.post('/api/instructions', {
      data: { yaml: 'name: Public Sharing Test\nsteps:\n  - text: Public content\n' },
    });
    expect(created.status(), await created.text()).toBe(201);
    instructionId = (await created.json() as { id: string }).id;

    expect((await visitor.request.get(`/api/instructions/${instructionId}`)).status()).toBe(404);

    const ownerPage = await owner.newPage();
    await ownerPage.goto(`/instruction/${instructionId}/edit`, { waitUntil: 'networkidle' });
    const sharingToggle = ownerPage.getByRole('button', { name: 'Sharing options' });
    await expect(sharingToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(ownerPage.getByRole('heading', { name: 'Sharing' })).toHaveCount(0);
    await sharingToggle.click();
    await expect(sharingToggle).toHaveAttribute('aria-expanded', 'true');
    const publicAudience = ownerPage.locator('fieldset').filter({
      has: ownerPage.getByText('Public', { exact: true }),
    });
    const registeredAudience = ownerPage.locator('fieldset').filter({
      has: ownerPage.getByText('All registered Users', { exact: true }),
    });
    await publicAudience.getByRole('checkbox', { name: 'View' }).check();
    await registeredAudience.getByRole('checkbox', { name: 'View' }).check();
    await ownerPage.getByRole('button', { name: 'Apply sharing' }).click();
    await expect(ownerPage.getByRole('button', { name: 'Apply sharing' })).toBeDisabled();

    const listed = await visitor.request.get('/api/instructions');
    expect((await listed.json() as Array<{ id: string }>).map(record => record.id)).toContain(instructionId);
    expect((await visitor.request.get(`/api/instructions/${instructionId}`)).status()).toBe(200);
    const registeredDetails = await registeredUser.request.get(`/api/instructions/${instructionId}`);
    expect(registeredDetails.status()).toBe(200);
    expect(await registeredDetails.json()).toMatchObject({
      permissions: { view: true, edit: false, duplicate: false },
    });

    const visitorPage = await visitor.newPage();
    await visitorPage.goto('/', { waitUntil: 'networkidle' });
    const card = visitorPage.locator('.card').filter({
      has: visitorPage.getByRole('heading', { name: 'Public Sharing Test' }),
    });
    await expect(card.getByRole('link', { name: 'Play' })).toBeVisible();
    await visitorPage.locator('#instruction-search').fill('Public Sharing Test');
    await expect(card).toBeVisible();
    await expect(card.getByRole('link', { name: 'Edit' })).toHaveCount(0);
    await expect(card.getByRole('button', { name: 'Duplicate' })).toHaveCount(0);

    expect((await visitor.request.put(`/api/instructions/${instructionId}`, {
      data: { yaml: 'name: Unauthorized edit\nsteps:\n' },
    })).status()).toBe(404);
    expect((await visitor.request.post(`/api/instructions/${instructionId}/duplicate`)).status()).toBe(404);
    expect((await visitor.request.delete(`/api/instructions/${instructionId}`)).status()).toBe(404);
  } finally {
    if (instructionId)
      await owner.request.delete(`/api/instructions/${instructionId}`);
    await owner.close();
    await registeredUser.close();
    await visitor.close();
  }
});

test('registered-User grants combine independently and revocation removes only that audience', async ({ browser }) => {
  const suffix = Date.now();
  const owner = await browser.newContext();
  const firstUser = await browser.newContext();
  const secondUser = await browser.newContext();
  const visitor = await browser.newContext();
  let instructionId: string | undefined;
  let duplicateId: string | undefined;

  try {
    const ownerId = await registerUser(owner, 'grant_owner', 'Grant Owner', suffix);
    const firstUserId = await registerUser(firstUser, 'grant_user', 'Grant User', suffix);
    await registerUser(secondUser, 'another_user', 'Another User', suffix);

    const created = await owner.request.post('/api/instructions', {
      data: { yaml: 'name: Audience Union Test\nsteps:\n  - text: Original content\n' },
    });
    expect(created.status(), await created.text()).toBe(201);
    instructionId = (await created.json() as { id: string }).id;

    const publicGrant = await owner.request.patch(`/api/instructions/${instructionId}/sharing`, {
      data: {
        public: { view: true, edit: false, duplicate: false },
      },
    });
    expect(publicGrant.status(), await publicGrant.text()).toBe(200);
    const registeredGrant = await owner.request.patch(`/api/instructions/${instructionId}/sharing`, {
      data: {
        registeredUsers: { view: true, edit: true, duplicate: true },
      },
    });
    expect(registeredGrant.status(), await registeredGrant.text()).toBe(200);
    expect(await (await owner.request.get(`/api/instructions/${instructionId}/sharing`)).json()).toMatchObject({
      public: { view: true, edit: false, duplicate: false },
      registeredUsers: { view: true, edit: true, duplicate: true },
    });

    const firstList = await firstUser.request.get('/api/instructions');
    const firstRecord = (await firstList.json() as Array<{ id: string; permissions: { view: boolean; edit: boolean; duplicate: boolean } }>)
      .find(record => record.id === instructionId);
    expect(firstRecord?.permissions).toMatchObject({ view: true, edit: true, duplicate: true });

    const unauthorizedGrantChange = await firstUser.request.patch(`/api/instructions/${instructionId}/sharing`, {
      data: {
        public: { view: false, edit: false, duplicate: false },
      },
    });
    expect(unauthorizedGrantChange.status()).toBe(404);
    expect((await firstUser.request.delete(`/api/instructions/${instructionId}`)).status()).toBe(404);

    const updated = await firstUser.request.put(`/api/instructions/${instructionId}`, {
      data: { yaml: 'name: Audience Union Test\nsteps:\n  - text: Updated by a registered User\n' },
    });
    expect(updated.status(), await updated.text()).toBe(200);
    expect((await updated.json() as { ownerId: string }).ownerId).toBe(ownerId);

    const duplicate = await firstUser.request.post(`/api/instructions/${instructionId}/duplicate`);
    expect(duplicate.status(), await duplicate.text()).toBe(201);
    const duplicatedRecord = await duplicate.json() as { id: string; ownerId: string };
    duplicateId = duplicatedRecord.id;
    expect(duplicatedRecord.ownerId).toBe(firstUserId);
    expect((await secondUser.request.get(`/api/instructions/${duplicateId}`)).status()).toBe(404);

    const invalidGrant = await owner.request.patch(`/api/instructions/${instructionId}/sharing`, {
      data: {
        registeredUsers: { view: false, edit: true, duplicate: false },
      },
    });
    expect(invalidGrant.status()).toBe(400);

    const revokeRegistered = await owner.request.patch(`/api/instructions/${instructionId}/sharing`, {
      data: {
        registeredUsers: { view: false, edit: false, duplicate: false },
      },
    });
    expect(revokeRegistered.status()).toBe(200);
    const firstAfterRevocation = await firstUser.request.get(`/api/instructions/${instructionId}`);
    expect(firstAfterRevocation.status()).toBe(200);
    expect(await firstAfterRevocation.json()).toMatchObject({
      permissions: {
        view: true,
        edit: false,
        duplicate: false,
        delete: false,
        manageSharing: false,
      },
    });
    const firstListAfterRevocation = await firstUser.request.get('/api/instructions');
    expect((await firstListAfterRevocation.json() as Array<{ id: string }>).map(record => record.id)).toContain(instructionId);
    expect((await firstUser.request.put(`/api/instructions/${instructionId}`, {
      data: { yaml: 'name: Unauthorized edit\nsteps:\n  - text: denied\n' },
    })).status()).toBe(404);
    expect((await visitor.request.get(`/api/instructions/${instructionId}`)).status()).toBe(200);

    const revokePublic = await owner.request.patch(`/api/instructions/${instructionId}/sharing`, {
      data: {
        public: { view: false, edit: false, duplicate: false },
      },
    });
    expect(revokePublic.status()).toBe(200);
    expect((await firstUser.request.get(`/api/instructions/${instructionId}`)).status()).toBe(404);
    expect((await secondUser.request.get(`/api/instructions/${instructionId}`)).status()).toBe(404);
    const firstFinalList = await firstUser.request.get('/api/instructions');
    const secondFinalList = await secondUser.request.get('/api/instructions');
    const visitorFinalList = await visitor.request.get('/api/instructions');
    expect((await firstFinalList.json() as Array<{ id: string }>).map(record => record.id)).not.toContain(instructionId);
    expect((await secondFinalList.json() as Array<{ id: string }>).map(record => record.id)).not.toContain(instructionId);
    expect((await visitorFinalList.json() as Array<{ id: string }>).map(record => record.id)).not.toContain(instructionId);

    const ownerAfterChanges = await owner.request.get(`/api/instructions/${instructionId}`);
    expect((await ownerAfterChanges.json() as { ownerId: string }).ownerId).toBe(ownerId);
  } finally {
    if (duplicateId)
      await owner.request.delete(`/api/instructions/${duplicateId}`);
    if (instructionId)
      await owner.request.delete(`/api/instructions/${instructionId}`);
    await owner.close();
    await firstUser.close();
    await secondUser.close();
    await visitor.close();
  }
});
