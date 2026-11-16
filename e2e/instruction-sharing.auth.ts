import type { BrowserContext, Page } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { expect, test } from '@playwright/test';
import { v7 as uuidv7 } from 'uuid';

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

async function applySharing(page: Page, instructionId: string, buttonName: string | RegExp) {
  const responsePromise = page.waitForResponse(response =>
    response.request().method() === 'PATCH'
    && new URL(response.url()).pathname === `/api/instructions/${instructionId}/sharing`,
  );
  await page.getByRole('button', { name: buttonName }).click();
  const response = await responsePromise;
  expect(response.ok(), await response.text()).toBeTruthy();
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
    await expect(ownerPage.getByRole('checkbox', { name: 'Allow others to reference this instruction' })).toBeVisible();
    const publicAudience = ownerPage.locator('fieldset').filter({
      has: ownerPage.getByText('Public', { exact: true }),
    });
    const registeredAudience = ownerPage.locator('fieldset').filter({
      has: ownerPage.getByText('All registered Users', { exact: true }),
    });
    await publicAudience.getByRole('checkbox', { name: 'View' }).check();
    await registeredAudience.getByRole('checkbox', { name: 'View' }).check();
    await applySharing(ownerPage, instructionId, 'Apply sharing');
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

test('duplicates a shared parent with its authorized nested reference intact', async ({ browser }) => {
  const suffix = Date.now();
  const owner = await browser.newContext();
  const reader = await browser.newContext();
  let childId: string | undefined;
  let parentId: string | undefined;
  let duplicateId: string | undefined;

  try {
    await registerUser(owner, 'nested_owner', 'Nested Owner', suffix);
    const readerId = await registerUser(reader, 'nested_reader', 'Nested Reader', suffix);

    const child = await owner.request.post('/api/instructions', {
      data: {
        yaml: `name: Nested Child ${suffix}\nsteps:\n  - text: Child content ${suffix}\n`,
        allowReference: true,
      },
    });
    expect(child.status(), await child.text()).toBe(201);
    childId = (await child.json() as { id: string }).id;

    const childGrant = await owner.request.patch(`/api/instructions/${childId}/sharing`, {
      data: {
        registeredUsers: { view: true, edit: false, duplicate: false },
      },
    });
    expect(childGrant.status(), await childGrant.text()).toBe(200);

    const parent = await owner.request.post('/api/instructions', {
      data: {
        yaml: `name: Shared Parent ${suffix}\nsteps:\n  - text: Start child\n    instruction: ${childId}\n`,
      },
    });
    expect(parent.status(), await parent.text()).toBe(201);
    parentId = (await parent.json() as { id: string }).id;

    const grant = await owner.request.patch(`/api/instructions/${parentId}/sharing`, {
      data: {
        registeredUsers: { view: true, edit: false, duplicate: true },
      },
    });
    expect(grant.status(), await grant.text()).toBe(200);
    expect((await reader.request.get(`/api/instructions/${childId}`)).status()).toBe(200);
    const sharedParent = await reader.request.get(`/api/instructions/${parentId}`);
    expect(sharedParent.status()).toBe(200);
    expect(await sharedParent.text()).not.toContain(`Private Child ${suffix}`);
    const readerPage = await reader.newPage();
    await readerPage.goto(`/instruction/${parentId}`, { waitUntil: 'networkidle' });
    await readerPage.getByRole('button', { name: 'Start' }).click();
    await expect(readerPage.locator('body')).toContainText(`Child content ${suffix}`);

    await readerPage.goto('/', { waitUntil: 'networkidle' });
    const parentCard = readerPage.locator('.card').filter({
      has: readerPage.getByRole('heading', { name: `Shared Parent ${suffix}` }),
    });
    const duplicateResponsePromise = readerPage.waitForResponse(response =>
      response.request().method() === 'POST'
      && new URL(response.url()).pathname === `/api/instructions/${parentId}/duplicate`,
    );
    await parentCard.getByRole('button', { name: 'Duplicate' }).click();
    const duplicate = await duplicateResponsePromise;
    expect(duplicate.status(), await duplicate.text()).toBe(201);
    const duplicated = await duplicate.json() as { id: string; ownerId: string; yaml: string };
    duplicateId = duplicated.id;
    expect(duplicated.ownerId).toBe(readerId);
    expect(duplicated.yaml).toContain(`instruction: ${childId}`);
    await expect(readerPage.getByRole('status').filter({ hasText: 'This copy still references' })).toHaveCount(0);
    expect((await reader.request.get(`/api/instructions/${duplicateId}`)).status()).toBe(200);
    expect((await owner.request.get(`/api/instructions/${duplicateId}`)).status()).toBe(404);
  } finally {
    if (duplicateId)
      await reader.request.delete(`/api/instructions/${duplicateId}`);
    if (parentId)
      await owner.request.delete(`/api/instructions/${parentId}`);
    if (childId)
      await owner.request.delete(`/api/instructions/${childId}`);
    await owner.close();
    await reader.close();
  }
});

test('nested instruction references require view and owner permission', async ({ browser }) => {
  const suffix = Date.now();
  const owner = await browser.newContext();
  const reader = await browser.newContext();
  let childId: string | undefined;
  let parentId: string | undefined;
  let ownerParentId: string | undefined;
  let cycleId: string | undefined;

  try {
    await registerUser(owner, 'reference_owner', 'Reference Owner', suffix);
    await registerUser(reader, 'reference_reader', 'Reference Reader', suffix);

    const child = await owner.request.post('/api/instructions', {
      data: {
        yaml: `name: Reference Target ${suffix}\nsteps:\n  - text: Target content ${suffix}\n`,
      },
    });
    expect(child.status(), await child.text()).toBe(201);
    childId = (await child.json() as { id: string }).id;

    const ownerPage = await owner.newPage();
    await ownerPage.goto(`/instruction/${childId}/edit`, { waitUntil: 'networkidle' });
    const referencePermission = ownerPage.getByRole('checkbox', {
      name: 'Allow others to reference this instruction',
    });
    await ownerPage.getByRole('button', { name: 'Sharing options' }).click();
    await expect(referencePermission).not.toBeChecked();
    await referencePermission.check();
    const enablePermission = ownerPage.waitForResponse(response =>
      response.request().method() === 'PUT'
      && new URL(response.url()).pathname === `/api/instructions/${childId}`,
    );
    await ownerPage.getByRole('button', { name: 'Save' }).click();
    expect((await enablePermission).status()).toBe(200);

    const childGrant = await owner.request.patch(`/api/instructions/${childId}/sharing`, {
      data: {
        registeredUsers: { view: true, edit: false, duplicate: false },
      },
    });
    expect(childGrant.status(), await childGrant.text()).toBe(200);

    const parent = await reader.request.post('/api/instructions', {
      data: {
        yaml: `name: Referencing Parent ${suffix}\nsteps:\n  - text: Start target\n    instruction: ${childId}\n`,
      },
    });
    expect(parent.status(), await parent.text()).toBe(201);
    parentId = (await parent.json() as { id: string }).id;
    expect((await owner.request.get(`/api/instructions/${parentId}`)).status()).toBe(404);

    const ownerList = await owner.request.get('/api/instructions');
    const childSummary = (await ownerList.json() as Array<{
      id: string;
      permissions: { inUse?: boolean };
    }>).find(record => record.id === childId);
    expect(childSummary?.permissions.inUse).toBe(true);

    const readerList = await reader.request.get('/api/instructions');
    const readerChild = (await readerList.json() as Array<{
      id: string;
      permissions: Record<string, unknown>;
    }>).find(record => record.id === childId);
    expect(readerChild?.permissions).not.toHaveProperty('inUse');

    const readerPage = await reader.newPage();
    await readerPage.goto(`/instruction/${parentId}`, { waitUntil: 'networkidle' });
    await readerPage.getByRole('button', { name: 'Start' }).click();
    await expect(readerPage.locator('body')).toContainText(`Target content ${suffix}`);

    await ownerPage.goto(`/instruction/${childId}/edit`, { waitUntil: 'networkidle' });
    const revokePermission = ownerPage.getByRole('checkbox', {
      name: 'Allow others to reference this instruction',
    });
    await ownerPage.getByRole('button', { name: 'Sharing options' }).click();
    await expect(revokePermission).toBeChecked();
    await revokePermission.uncheck();
    const revokeResponse = ownerPage.waitForResponse(response =>
      response.request().method() === 'PUT'
      && new URL(response.url()).pathname === `/api/instructions/${childId}`,
    );
    await ownerPage.getByRole('button', { name: 'Save' }).click();
    expect((await revokeResponse).status()).toBe(200);

    const unchangedParent = await reader.request.get(`/api/instructions/${parentId}`);
    expect(unchangedParent.status()).toBe(200);
    const unchangedParentRecord = await unchangedParent.json() as {
      instruction: { steps: Array<{ instruction?: string }> };
    };
    expect(unchangedParentRecord.instruction.steps[0]?.instruction).toBe(childId);
    await readerPage.goto(`/instruction/${parentId}`, { waitUntil: 'networkidle' });
    await expect(readerPage.locator('body')).toContainText('A nested instruction is no longer available for reference.');

    const deniedReference = await reader.request.post('/api/instructions', {
      data: {
        yaml: `name: Denied Parent ${suffix}\nsteps:\n  - text: Start target\n    instruction: ${childId}\n`,
      },
    });
    expect(deniedReference.status()).toBe(403);
    expect(await deniedReference.json()).toMatchObject({
      data: { code: 'reference_permission_denied' },
    });

    const ownerParent = await owner.request.post('/api/instructions', {
      data: {
        yaml: `name: Owner Parent ${suffix}\nsteps:\n  - text: Start own target\n    instruction: ${childId}\n`,
      },
    });
    expect(ownerParent.status(), await ownerParent.text()).toBe(201);
    ownerParentId = (await ownerParent.json() as { id: string }).id;

    const cycle = await owner.request.post('/api/instructions', {
      data: { yaml: `name: Cycle ${suffix}\nsteps:\n  - text: Step\n` },
    });
    expect(cycle.status(), await cycle.text()).toBe(201);
    cycleId = (await cycle.json() as { id: string }).id;
    const cycleUpdate = await owner.request.put(`/api/instructions/${cycleId}`, {
      data: {
        yaml: `name: Cycle ${suffix}\nsteps:\n  - text: Loop\n    instruction: ${cycleId}\n`,
      },
    });
    expect(cycleUpdate.status()).toBe(400);
    expect(await cycleUpdate.json()).toMatchObject({
      data: { code: 'cyclic_reference' },
    });
  } finally {
    if (parentId)
      await reader.request.delete(`/api/instructions/${parentId}`);
    if (ownerParentId)
      await owner.request.delete(`/api/instructions/${ownerParentId}`);
    if (cycleId)
      await owner.request.delete(`/api/instructions/${cycleId}`);
    if (childId)
      await owner.request.delete(`/api/instructions/${childId}`);
    await owner.close();
    await reader.close();
  }
});

test('protects nested media on direct requests as well as playback requests', async ({ browser }) => {
  const suffix = Date.now();
  const owner = await browser.newContext();
  const reader = await browser.newContext();
  const draftId = uuidv7();
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  let childId: string | undefined;
  let parentId: string | undefined;

  try {
    await registerUser(owner, 'media_owner', 'Media Owner', suffix);
    await registerUser(reader, 'media_reader', 'Media Reader', suffix);

    const intent = await owner.request.post('/api/media/upload-intents', {
      data: {
        filename: 'private-child.png',
        contentType: 'image/png',
        size: image.length,
        draftId,
      },
    });
    expect(intent.status(), await intent.text()).toBe(200);
    const upload = await intent.json() as {
      assetId: string;
      uploadUrl: string;
      requiredHeaders: Record<string, string>;
    };
    const uploaded = await owner.request.put(upload.uploadUrl, {
      data: image,
      headers: upload.requiredHeaders,
    });
    expect(uploaded.ok()).toBeTruthy();

    const completed = await owner.request.post(`/api/media/${upload.assetId}/complete`, {
      data: { draftId },
    });
    expect(completed.status(), await completed.text()).toBe(200);

    const child = await owner.request.post('/api/instructions', {
      data: {
        draftId,
        yaml: `name: Private Media Child ${suffix}\nsteps:\n  - text: Child image\n    image: ${upload.assetId}\n`,
      },
    });
    expect(child.status(), await child.text()).toBe(201);
    childId = (await child.json() as { id: string }).id;

    const parent = await owner.request.post('/api/instructions', {
      data: {
        yaml: `name: Shared Media Parent ${suffix}\nsteps:\n  - text: Start child\n    instruction: ${childId}\n`,
      },
    });
    expect(parent.status(), await parent.text()).toBe(201);
    parentId = (await parent.json() as { id: string }).id;
    const grant = await owner.request.patch(`/api/instructions/${parentId}/sharing`, {
      data: {
        registeredUsers: { view: true, edit: false, duplicate: false },
      },
    });
    expect(grant.status(), await grant.text()).toBe(200);

    const directOwnerRequest = await owner.request.get(`/api/media/${upload.assetId}`, { maxRedirects: 0 });
    expect(directOwnerRequest.status()).toBe(302);
    expect(directOwnerRequest.headers().location).toContain('X-Amz-Signature=');

    const directReaderRequest = await reader.request.get(`/api/media/${upload.assetId}`);
    expect(directReaderRequest.status()).toBe(404);
    const nestedMediaRequest = await reader.request.post(`/api/instructions/${parentId}/media-urls`, {
      data: {
        media: [
          { instructionId: childId, assetId: upload.assetId },
        ],
      },
    });
    expect(nestedMediaRequest.status()).toBe(404);
  } finally {
    if (parentId)
      await owner.request.delete(`/api/instructions/${parentId}`);
    if (childId)
      await owner.request.delete(`/api/instructions/${childId}`);
    await owner.close();
    await reader.close();
  }
});

test('warns before sharing a parent whose nested instruction is inaccessible', async ({ browser }) => {
  const suffix = Date.now();
  const owner = await browser.newContext();
  const reader = await browser.newContext();
  let childId: string | undefined;
  let parentId: string | undefined;

  try {
    await registerUser(owner, 'warning_owner', 'Warning Owner', suffix);
    await registerUser(reader, 'warning_reader', 'Warning Reader', suffix);

    const child = await owner.request.post('/api/instructions', {
      data: { yaml: `name: Private Warning Child ${suffix}\nsteps:\n  - text: Child detail\n` },
    });
    expect(child.status(), await child.text()).toBe(201);
    childId = (await child.json() as { id: string }).id;

    const parent = await owner.request.post('/api/instructions', {
      data: {
        yaml: `name: Warning Parent ${suffix}\nsteps:\n  - text: Start child\n    instruction: ${childId}\n`,
      },
    });
    expect(parent.status(), await parent.text()).toBe(201);
    parentId = (await parent.json() as { id: string }).id;

    const ownerPage = await owner.newPage();
    await ownerPage.goto(`/instruction/${parentId}/edit`, { waitUntil: 'networkidle' });
    await ownerPage.getByRole('button', { name: 'Sharing options' }).click();
    const registeredAudience = ownerPage.locator('fieldset').filter({
      has: ownerPage.getByText('All registered Users', { exact: true }),
    });
    await registeredAudience.getByRole('checkbox', { name: 'View' }).check();
    await ownerPage.getByRole('button', { name: 'Apply sharing' }).click();

    await expect(ownerPage.getByRole('alert')).toContainText('Some nested instructions will not be accessible');
    expect((await reader.request.get(`/api/instructions/${parentId}`)).status()).toBe(404);

    await applySharing(ownerPage, parentId, 'Apply sharing only');
    expect((await reader.request.get(`/api/instructions/${parentId}`)).status()).toBe(200);
    expect((await reader.request.get(`/api/instructions/${childId}`)).status()).toBe(404);

    await registeredAudience.getByRole('checkbox', { name: 'Duplicate' }).check();
    await ownerPage.getByRole('button', { name: 'Apply sharing' }).click();
    await expect(ownerPage.getByRole('alert')).toContainText('Some nested instructions will not be accessible');
    await applySharing(ownerPage, parentId, /Apply sharing and grant view access to \d+ nested instructions you own/);
    const childGrants = await owner.request.get(`/api/instructions/${childId}/sharing`);
    expect(childGrants.status()).toBe(200);
    expect(await childGrants.json()).toMatchObject({
      registeredUsers: { view: true, edit: false, duplicate: false },
    });
    expect((await reader.request.get(`/api/instructions/${parentId}`)).status()).toBe(200);
    expect((await reader.request.get(`/api/instructions/${childId}`)).status()).toBe(200);
  } finally {
    if (parentId)
      await owner.request.delete(`/api/instructions/${parentId}`);
    if (childId)
      await owner.request.delete(`/api/instructions/${childId}`);
    await owner.close();
    await reader.close();
  }
});

test('nested sharing cannot grant access to another Owner\'s Instruction', async ({ browser }) => {
  const suffix = Date.now();
  const childOwner = await browser.newContext();
  const parentOwner = await browser.newContext();
  const reader = await browser.newContext();
  let childId: string | undefined;
  let parentId: string | undefined;

  try {
    await registerUser(childOwner, 'kid_owner', 'Nested Child Owner', suffix);
    await registerUser(parentOwner, 'parent_owner', 'Nested Parent Owner', suffix);
    await registerUser(reader, 'outsider', 'Nested External Reader', suffix);

    const child = await childOwner.request.post('/api/instructions', {
      data: {
        yaml: `name: Separately Owned Child ${suffix}\nsteps:\n  - text: Child private detail\n`,
        allowReference: true,
      },
    });
    expect(child.status(), await child.text()).toBe(201);
    childId = (await child.json() as { id: string }).id;
    const initialGrant = await childOwner.request.patch(`/api/instructions/${childId}/sharing`, {
      data: {
        public: { view: true, edit: false, duplicate: false },
      },
    });
    expect(initialGrant.status(), await initialGrant.text()).toBe(200);

    const parent = await parentOwner.request.post('/api/instructions', {
      data: {
        yaml: `name: Separately Owned Parent ${suffix}\nsteps:\n  - text: Start child\n    instruction: ${childId}\n`,
      },
    });
    expect(parent.status(), await parent.text()).toBe(201);
    parentId = (await parent.json() as { id: string }).id;
    const revokeChild = await childOwner.request.patch(`/api/instructions/${childId}/sharing`, {
      data: {
        public: { view: false, edit: false, duplicate: false },
      },
    });
    expect(revokeChild.status(), await revokeChild.text()).toBe(200);

    const ownerPage = await parentOwner.newPage();
    await ownerPage.goto(`/instruction/${parentId}/edit`, { waitUntil: 'networkidle' });
    await ownerPage.getByRole('button', { name: 'Sharing options' }).click();
    const registeredAudience = ownerPage.locator('fieldset').filter({
      has: ownerPage.getByText('All registered Users', { exact: true }),
    });
    await registeredAudience.getByRole('checkbox', { name: 'View' }).check();
    await ownerPage.getByRole('button', { name: 'Apply sharing' }).click();
    await expect(ownerPage.getByRole('alert')).toContainText('Their owners must grant access');
    await expect(ownerPage.getByRole('button', {
      name: /Apply sharing and grant view access/,
    })).toHaveCount(0);

    const grantsBeforeApply = await childOwner.request.get(`/api/instructions/${childId}/sharing`);
    expect(await grantsBeforeApply.json()).toMatchObject({
      public: { view: false, edit: false, duplicate: false },
      registeredUsers: { view: false, edit: false, duplicate: false },
    });

    await applySharing(ownerPage, parentId, 'Apply sharing only');
    expect((await reader.request.get(`/api/instructions/${parentId}`)).status()).toBe(200);
    expect((await reader.request.get(`/api/instructions/${childId}`)).status()).toBe(404);
    const grantsAfterApply = await childOwner.request.get(`/api/instructions/${childId}/sharing`);
    expect(await grantsAfterApply.json()).toMatchObject({
      public: { view: false, edit: false, duplicate: false },
      registeredUsers: { view: false, edit: false, duplicate: false },
    });
  } finally {
    if (parentId)
      await parentOwner.request.delete(`/api/instructions/${parentId}`);
    if (childId)
      await childOwner.request.delete(`/api/instructions/${childId}`);
    await childOwner.close();
    await parentOwner.close();
    await reader.close();
  }
});

test('public and Sharing Group parent grants do not grant child access', async ({ browser }) => {
  const suffix = Date.now();
  const owner = await browser.newContext();
  const member = await browser.newContext();
  const visitor = await browser.newContext();
  let childId: string | undefined;
  let parentId: string | undefined;
  let groupId: string | undefined;

  try {
    await registerUser(owner, 'audience_owner', 'Audience Owner', suffix);
    await registerUser(member, 'audience_member', 'Audience Member', suffix);

    const child = await owner.request.post('/api/instructions', {
      data: { yaml: `name: Audience Private Child ${suffix}\nsteps:\n  - text: Child only\n` },
    });
    expect(child.status(), await child.text()).toBe(201);
    childId = (await child.json() as { id: string }).id;
    const parent = await owner.request.post('/api/instructions', {
      data: {
        yaml: `name: Audience Parent ${suffix}\nsteps:\n  - text: Start child\n    instruction: ${childId}\n`,
      },
    });
    expect(parent.status(), await parent.text()).toBe(201);
    parentId = (await parent.json() as { id: string }).id;

    const publicGrant = await owner.request.patch(`/api/instructions/${parentId}/sharing`, {
      data: {
        public: { view: true, edit: false, duplicate: false },
      },
    });
    expect(publicGrant.status(), await publicGrant.text()).toBe(200);
    expect((await visitor.request.get(`/api/instructions/${parentId}`)).status()).toBe(200);
    expect((await visitor.request.get(`/api/instructions/${childId}`)).status()).toBe(404);

    const group = await owner.request.post('/api/groups', {
      data: { name: `Nested audience ${suffix}` },
    });
    expect(group.status(), await group.text()).toBe(201);
    groupId = (await group.json() as { id: string }).id;
    const addedMember = await owner.request.post(`/api/groups/${groupId}/members`, {
      data: { username: `audience_member_${suffix}` },
    });
    expect(addedMember.status(), await addedMember.text()).toBe(201);

    const groupGrant = await owner.request.patch(`/api/instructions/${parentId}/sharing`, {
      data: {
        public: { view: false, edit: false, duplicate: false },
        groups: {
          [groupId]: { view: true, edit: false, duplicate: false },
        },
      },
    });
    expect(groupGrant.status(), await groupGrant.text()).toBe(200);
    expect((await member.request.get(`/api/instructions/${parentId}`)).status()).toBe(200);
    expect((await member.request.get(`/api/instructions/${childId}`)).status()).toBe(404);
    expect((await visitor.request.get(`/api/instructions/${parentId}`)).status()).toBe(404);
  } finally {
    if (parentId)
      await owner.request.delete(`/api/instructions/${parentId}`);
    if (childId)
      await owner.request.delete(`/api/instructions/${childId}`);
    if (groupId)
      await owner.request.delete(`/api/groups/${groupId}`);
    await owner.close();
    await member.close();
    await visitor.close();
  }
});
