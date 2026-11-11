import type { BrowserContext } from '@playwright/test';
import { expect, test } from '@playwright/test';

async function registerUser(
  context: BrowserContext,
  username: string,
  suffix: number,
): Promise<string> {
  const response = await context.request.post('/api/auth/sign-up/email', {
    data: {
      bootstrapToken: 'e2e-bootstrap-token',
      email: `${username}_${suffix}@example.test`,
      name: username,
      password: 'a-safe-e2e-password',
      username: `${username}_${suffix}`,
    },
  });
  expect(response.status(), await response.text()).toBe(200);
  const session = await context.request.get('/api/auth/get-session');
  return (await session.json() as { user: { id: string } }).user.id;
}

test('Sharing Group grants give current members the granted Instruction actions', async ({ browser }) => {
  const suffix = Date.now();
  const instructionOwner = await browser.newContext();
  const groupOwner = await browser.newContext();
  const member = await browser.newContext();
  let groupId: string | undefined;
  let instructionId: string | undefined;

  try {
    await registerUser(instructionOwner, 'inst_owner', suffix);
    await registerUser(groupOwner, 'group_owner', suffix);
    await registerUser(member, 'group_member', suffix);

    const groupName = `Instruction audience ${suffix}`;
    const groupResponse = await groupOwner.request.post('/api/groups', {
      data: { name: groupName },
    });
    expect(groupResponse.status(), await groupResponse.text()).toBe(201);
    groupId = (await groupResponse.json() as { id: string }).id;

    const addedMember = await groupOwner.request.post(`/api/groups/${groupId}/members`, {
      data: { username: `group_member_${suffix}` },
    });
    expect(addedMember.status(), await addedMember.text()).toBe(201);

    const created = await instructionOwner.request.post('/api/instructions', {
      data: { yaml: 'name: Group Audience Test\nsteps:\n  - text: Shared with the Group\n' },
    });
    expect(created.status(), await created.text()).toBe(201);
    instructionId = (await created.json() as { id: string }).id;

    const ownerPage = await instructionOwner.newPage();
    await ownerPage.goto(`/instruction/${instructionId}/edit`, { waitUntil: 'networkidle' });
    await ownerPage.getByRole('button', { name: 'Sharing options' }).click();
    const groupControls = ownerPage.locator('fieldset').filter({
      has: ownerPage.getByText(groupName, { exact: true }),
    });
    await groupControls.getByRole('checkbox', { name: 'View' }).check();
    const sharingSavePromise = ownerPage.waitForResponse(response =>
      response.request().method() === 'PATCH'
      && new URL(response.url()).pathname === `/api/instructions/${instructionId}/sharing`,
    );
    await ownerPage.getByRole('button', { name: 'Apply sharing' }).click();
    expect((await sharingSavePromise).ok()).toBeTruthy();
    await expect(ownerPage.getByRole('button', { name: 'Apply sharing' })).toBeDisabled();

    const memberDetails = await member.request.get(`/api/instructions/${instructionId}`);
    expect(memberDetails.status(), await memberDetails.text()).toBe(200);
    expect(await memberDetails.json()).toMatchObject({
      permissions: { view: true, edit: false, duplicate: false },
    });
  } finally {
    if (instructionId)
      await instructionOwner.request.delete(`/api/instructions/${instructionId}`);
    if (groupId)
      await groupOwner.request.delete(`/api/groups/${groupId}`);
    await instructionOwner.close();
    await groupOwner.close();
    await member.close();
  }
});

test('Sharing Group permissions combine by membership and disappear with membership or Group deletion', async ({ browser }) => {
  const suffix = Date.now();
  const instructionOwner = await browser.newContext();
  const firstGroupOwner = await browser.newContext();
  const secondGroupOwner = await browser.newContext();
  const manager = await browser.newContext();
  const secondGroupMember = await browser.newContext();
  const overlappingMember = await browser.newContext();
  const visitor = await browser.newContext();
  let firstGroupId: string | undefined;
  let secondGroupId: string | undefined;
  let instructionId: string | undefined;
  let duplicateId: string | undefined;

  try {
    await registerUser(instructionOwner, 'union_owner', suffix);
    await registerUser(firstGroupOwner, 'first_group', suffix);
    await registerUser(secondGroupOwner, 'second_group', suffix);
    const managerId = await registerUser(manager, 'group_manager', suffix);
    await registerUser(secondGroupMember, 'second_member', suffix);
    const overlappingMemberId = await registerUser(overlappingMember, 'overlap_member', suffix);

    const firstGroup = await firstGroupOwner.request.post('/api/groups', {
      data: { name: `First audience ${suffix}` },
    });
    expect(firstGroup.status(), await firstGroup.text()).toBe(201);
    firstGroupId = (await firstGroup.json() as { id: string }).id;
    const secondGroup = await secondGroupOwner.request.post('/api/groups', {
      data: { name: `Second audience ${suffix}` },
    });
    expect(secondGroup.status(), await secondGroup.text()).toBe(201);
    secondGroupId = (await secondGroup.json() as { id: string }).id;

    for (const [groupId, context, username] of [
      [firstGroupId, firstGroupOwner, `group_manager_${suffix}`],
      [firstGroupId, firstGroupOwner, `overlap_member_${suffix}`],
      [secondGroupId, secondGroupOwner, `second_member_${suffix}`],
      [secondGroupId, secondGroupOwner, `overlap_member_${suffix}`],
    ] as const) {
      const response = await context.request.post(`/api/groups/${groupId}/members`, {
        data: { username },
      });
      expect(response.status(), await response.text()).toBe(201);
    }

    const promotion = await firstGroupOwner.request.put(`/api/groups/${firstGroupId}/members/${managerId}`, {
      data: { role: 'manager' },
    });
    expect(promotion.status(), await promotion.text()).toBe(200);

    const created = await instructionOwner.request.post('/api/instructions', {
      data: { yaml: 'name: Group Permissions Union\nsteps:\n  - text: Audience-specific actions\n' },
    });
    expect(created.status(), await created.text()).toBe(201);
    instructionId = (await created.json() as { id: string }).id;

    const grant = await instructionOwner.request.patch(`/api/instructions/${instructionId}/sharing`, {
      data: {
        public: { view: true, edit: false, duplicate: false },
        groups: {
          [firstGroupId]: { view: true, edit: false, duplicate: false },
          [secondGroupId]: { view: true, edit: true, duplicate: true },
        },
      },
    });
    expect(grant.status(), await grant.text()).toBe(200);
    expect(await grant.json()).toMatchObject({
      public: { view: true, edit: false, duplicate: false },
      groups: {
        [firstGroupId]: { view: true, edit: false, duplicate: false },
        [secondGroupId]: { view: true, edit: true, duplicate: true },
      },
    });

    for (const context of [firstGroupOwner, manager]) {
      const details = await context.request.get(`/api/instructions/${instructionId}`);
      expect(details.status(), await details.text()).toBe(200);
      expect(await details.json()).toMatchObject({
        permissions: {
          view: true,
          edit: false,
          duplicate: false,
          delete: false,
          manageSharing: false,
        },
      });
      expect((await context.request.put(`/api/instructions/${instructionId}`, {
        data: { yaml: 'name: Unauthorized edit\nsteps:\n' },
      })).status()).toBe(404);
      expect((await context.request.post(`/api/instructions/${instructionId}/duplicate`)).status()).toBe(404);
      expect((await context.request.delete(`/api/instructions/${instructionId}`)).status()).toBe(404);
    }

    const secondGroupOwnerDetails = await secondGroupOwner.request.get(`/api/instructions/${instructionId}`);
    expect(await secondGroupOwnerDetails.json()).toMatchObject({
      permissions: { view: true, edit: true, duplicate: true },
    });
    const secondMemberDetails = await secondGroupMember.request.get(`/api/instructions/${instructionId}`);
    expect(await secondMemberDetails.json()).toMatchObject({
      permissions: { view: true, edit: true, duplicate: true },
    });
    const overlappingDetails = await overlappingMember.request.get(`/api/instructions/${instructionId}`);
    expect(await overlappingDetails.json()).toMatchObject({
      permissions: { view: true, edit: true, duplicate: true },
    });
    const listed = await manager.request.get('/api/instructions');
    const listedInstruction = (await listed.json() as Array<{
      id: string;
      permissions: { view: boolean; edit: boolean; duplicate: boolean };
    }>).find(record => record.id === instructionId);
    expect(listedInstruction?.permissions).toMatchObject({
      view: true,
      edit: false,
      duplicate: false,
    });

    const updated = await secondGroupMember.request.put(`/api/instructions/${instructionId}`, {
      data: { yaml: 'name: Group Permissions Union\nsteps:\n  - text: Edited by a Group member\n' },
    });
    expect(updated.status(), await updated.text()).toBe(200);
    const duplicated = await secondGroupMember.request.post(`/api/instructions/${instructionId}/duplicate`);
    expect(duplicated.status(), await duplicated.text()).toBe(201);
    duplicateId = (await duplicated.json() as { id: string }).id;

    const removed = await secondGroupOwner.request.delete(`/api/groups/${secondGroupId}/members/${overlappingMemberId}`);
    expect(removed.status(), await removed.text()).toBe(204);
    const afterRemoval = await overlappingMember.request.get(`/api/instructions/${instructionId}`);
    expect(await afterRemoval.json()).toMatchObject({
      permissions: { view: true, edit: false, duplicate: false },
    });

    const deletedGroup = await secondGroupOwner.request.delete(`/api/groups/${secondGroupId}`);
    expect(deletedGroup.status(), await deletedGroup.text()).toBe(204);
    expect((await secondGroupOwner.request.get(`/api/instructions/${instructionId}`)).status()).toBe(200);
    expect(await (await secondGroupOwner.request.get(`/api/instructions/${instructionId}`)).json()).toMatchObject({
      permissions: { view: true, edit: false, duplicate: false },
    });
    expect(await (await overlappingMember.request.get(`/api/instructions/${instructionId}`)).json()).toMatchObject({
      permissions: { view: true, edit: false, duplicate: false },
    });
    expect(await (await visitor.request.get(`/api/instructions/${instructionId}`)).json()).toMatchObject({
      permissions: { view: true, edit: false, duplicate: false },
    });
    const remainingSharing = await instructionOwner.request.get(`/api/instructions/${instructionId}/sharing`);
    const remainingGrants = await remainingSharing.json() as {
      public: { view: boolean; edit: boolean; duplicate: boolean };
      groups: Record<string, { view: boolean; edit: boolean; duplicate: boolean }>;
    };
    expect(remainingGrants).toMatchObject({
      public: { view: true, edit: false, duplicate: false },
      groups: {
        [firstGroupId]: { view: true, edit: false, duplicate: false },
      },
    });
    expect(remainingGrants.groups).not.toHaveProperty(secondGroupId);
    expect((await secondGroupMember.request.get(`/api/instructions/${instructionId}`)).status()).toBe(200);
    expect(await (await secondGroupMember.request.get(`/api/instructions/${instructionId}`)).json()).toMatchObject({
      permissions: { view: true, edit: false, duplicate: false },
    });
  } finally {
    if (duplicateId)
      await secondGroupMember.request.delete(`/api/instructions/${duplicateId}`);
    if (instructionId)
      await instructionOwner.request.delete(`/api/instructions/${instructionId}`);
    if (firstGroupId)
      await firstGroupOwner.request.delete(`/api/groups/${firstGroupId}`);
    if (secondGroupId)
      await secondGroupOwner.request.delete(`/api/groups/${secondGroupId}`);
    await instructionOwner.close();
    await firstGroupOwner.close();
    await secondGroupOwner.close();
    await manager.close();
    await secondGroupMember.close();
    await overlappingMember.close();
    await visitor.close();
  }
});
