import { expect, test } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

let adminUsername = '';

async function registerUser(
  context: import('@playwright/test').BrowserContext,
  username: string,
  suffix: number,
  bootstrap: boolean = false,
) {
  const response = await context.request.post('/api/auth/sign-up/email', {
    data: {
      ...(bootstrap && { bootstrapToken: 'e2e-bootstrap-token' }),
      email: `${username}_${suffix}@example.test`,
      name: username,
      password: 'a-safe-e2e-password',
      username: `${username}_${suffix}`,
    },
  });
  expect(response.status(), await response.text()).toBe(200);
  return `${username}_${suffix}`;
}

async function signInAsAdmin(context: import('@playwright/test').BrowserContext) {
  const response = await context.request.post('/api/auth/sign-in/username', {
    data: {
      username: adminUsername,
      password: 'a-safe-e2e-password',
    },
  });
  expect(response.status(), await response.text()).toBe(200);
}

test('a signed-in non-admin sees account controls instead of the sign-in link', async ({ browser }) => {
  const suffix = Date.now();
  const adminContext = await browser.newContext();
  const userContext = await browser.newContext();

  try {
    adminUsername = await registerUser(adminContext, 'account_admin', suffix, true);
    const username = await registerUser(userContext, 'account_user', suffix);
    const signInResponse = await userContext.request.post('/api/auth/sign-in/username', {
      headers: { Origin: 'http://localhost:6767' },
      data: { username, password: 'a-safe-e2e-password' },
    });
    expect(signInResponse.status(), await signInResponse.text()).toBe(200);
    const page = await userContext.newPage();

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.locator('button[popovertarget="account-controls-popover"]')).toContainText(username.slice(0, 2).toUpperCase());
    await page.locator('button[popovertarget="account-controls-popover"]').click();
    const accountMenu = page.locator('#account-controls-popover');
    await expect(accountMenu.getByRole('link', { name: 'Account settings' })).toBeVisible();
    await expect(accountMenu.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await expect(accountMenu.getByRole('link', { name: 'Sign in' })).toHaveCount(0);
  } finally {
    await adminContext.close();
    await userContext.close();
  }
});

test('instance administrators can suspend and reactivate a User', async ({ browser }) => {
  const suffix = Date.now();
  const adminContext = await browser.newContext();
  const userContext = await browser.newContext();

  try {
    if (adminUsername)
      await signInAsAdmin(adminContext);
    else
      adminUsername = await registerUser(adminContext, 'admin', suffix, true);
    const adminSession = await adminContext.request.get('/api/auth/get-session');
    const adminId = (await adminSession.json() as { user: { id: string } }).user.id;
    const selfSuspension = await adminContext.request.patch(`/api/admin/users/${adminId}`, {
      data: { suspended: true },
    });
    expect(selfSuspension.status()).toBe(400);

    const username = await registerUser(userContext, 'suspended_user', suffix);
    const groupResponse = await adminContext.request.post('/api/groups', {
      data: { name: `Suspension Group ${suffix}` },
    });
    expect(groupResponse.status(), await groupResponse.text()).toBe(201);
    const groupId = (await groupResponse.json() as { id: string }).id;
    const addMember = await adminContext.request.post(`/api/groups/${groupId}/members`, {
      data: { username },
    });
    expect(addMember.status(), await addMember.text()).toBe(201);

    const groupInstruction = await adminContext.request.post('/api/instructions', {
      data: { yaml: `name: Group Access ${suffix}\nsteps:\n  - text: Membership access\n` },
    });
    expect(groupInstruction.status(), await groupInstruction.text()).toBe(201);
    const groupInstructionId = (await groupInstruction.json() as { id: string }).id;
    const groupGrant = await adminContext.request.patch(`/api/instructions/${groupInstructionId}/sharing`, {
      data: {
        groups: {
          [groupId]: { view: true, edit: false, duplicate: false },
        },
      },
    });
    expect(groupGrant.status(), await groupGrant.text()).toBe(200);
    const publicInstruction = await adminContext.request.post('/api/instructions', {
      data: { yaml: `name: Public Access ${suffix}\nsteps:\n  - text: Public access\n` },
    });
    expect(publicInstruction.status(), await publicInstruction.text()).toBe(201);
    const publicInstructionId = (await publicInstruction.json() as { id: string }).id;
    const publicGrant = await adminContext.request.patch(`/api/instructions/${publicInstructionId}/sharing`, {
      data: {
        public: { view: true, edit: false, duplicate: false },
      },
    });
    expect(publicGrant.status(), await publicGrant.text()).toBe(200);
    expect((await userContext.request.get(`/api/instructions/${groupInstructionId}`)).status()).toBe(200);
    expect((await userContext.request.get(`/api/instructions/${publicInstructionId}`)).status()).toBe(200);
    expect((await userContext.request.get('/api/admin/users')).status()).toBe(403);

    const page = await adminContext.newPage();
    await page.goto('/admin/users', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'User management' })).toBeVisible();

    const user = page.getByRole('row').filter({ hasText: username });
    await user.getByRole('button', { name: 'Suspend' }).click();
    await expect(user.getByRole('button', { name: 'Reactivate' })).toBeVisible();
    await expect.poll(async () => {
      const response = await userContext.request.get('/api/auth/get-session');
      return response.json();
    }).toBeNull();
    expect((await userContext.request.get(`/api/instructions/${groupInstructionId}`)).status()).toBe(404);
    expect((await userContext.request.get(`/api/instructions/${publicInstructionId}`)).status()).toBe(200);

    const deniedSignIn = await userContext.request.post('/api/auth/sign-in/username', {
      data: { username, password: 'a-safe-e2e-password' },
    });
    expect(deniedSignIn.status()).toBe(403);

    await user.getByRole('button', { name: 'Reactivate' }).click();
    const restoredSignIn = await userContext.request.post('/api/auth/sign-in/username', {
      data: { username, password: 'a-safe-e2e-password' },
    });
    expect(restoredSignIn.status()).toBe(200);
    expect((await userContext.request.get(`/api/instructions/${groupInstructionId}`)).status()).toBe(200);
  } finally {
    await adminContext.close();
    await userContext.close();
  }
});

test('permanent User deletion warns before removing owned Instructions and Groups', async ({ browser }) => {
  const suffix = Date.now();
  const adminContext = await browser.newContext();
  const ownerContext = await browser.newContext();
  const memberContext = await browser.newContext();

  try {
    await signInAsAdmin(adminContext);
    const username = await registerUser(ownerContext, 'deletion_owner', suffix);
    await registerUser(memberContext, 'deletion_member', suffix);

    const remainingGroupName = `Remaining Group ${suffix}`;
    const remainingGroupResponse = await adminContext.request.post('/api/groups', {
      data: { name: remainingGroupName },
    });
    expect(remainingGroupResponse.status(), await remainingGroupResponse.text()).toBe(201);
    const remainingGroupId = (await remainingGroupResponse.json() as { id: string }).id;
    const addToRemainingGroup = await adminContext.request.post(`/api/groups/${remainingGroupId}/members`, {
      data: { username },
    });
    expect(addToRemainingGroup.status(), await addToRemainingGroup.text()).toBe(201);
    const membershipInstruction = await adminContext.request.post('/api/instructions', {
      data: { yaml: `name: Membership Instruction ${suffix}\nsteps:\n  - text: Group membership access\n` },
    });
    expect(membershipInstruction.status(), await membershipInstruction.text()).toBe(201);
    const membershipInstructionId = (await membershipInstruction.json() as { id: string }).id;
    const membershipGrant = await adminContext.request.patch(`/api/instructions/${membershipInstructionId}/sharing`, {
      data: {
        groups: {
          [remainingGroupId]: { view: true, edit: false, duplicate: false },
        },
      },
    });
    expect(membershipGrant.status(), await membershipGrant.text()).toBe(200);

    const groupName = `Deletion Group ${suffix}`;
    const groupResponse = await ownerContext.request.post('/api/groups', {
      data: { name: groupName },
    });
    expect(groupResponse.status(), await groupResponse.text()).toBe(201);
    const groupId = (await groupResponse.json() as { id: string }).id;

    const memberResponse = await ownerContext.request.post(`/api/groups/${groupId}/members`, {
      data: { username: `deletion_member_${suffix}` },
    });
    expect(memberResponse.status(), await memberResponse.text()).toBe(201);

    const instructionName = `Deletion Instruction ${suffix}`;
    const instructionResponse = await ownerContext.request.post('/api/instructions', {
      data: { yaml: `name: ${instructionName}\nsteps:\n  - text: Owned content\n` },
    });
    expect(instructionResponse.status(), await instructionResponse.text()).toBe(201);
    const instructionId = (await instructionResponse.json() as { id: string }).id;

    const grantResponse = await ownerContext.request.patch(`/api/instructions/${instructionId}/sharing`, {
      data: {
        public: { view: true, edit: false, duplicate: false },
        groups: {
          [groupId]: { view: true, edit: false, duplicate: false },
        },
      },
    });
    expect(grantResponse.status(), await grantResponse.text()).toBe(200);
    expect(await (await memberContext.request.get(`/api/instructions/${instructionId}`)).json()).toMatchObject({
      permissions: { view: true },
    });
    expect((await ownerContext.request.get(`/api/instructions/${membershipInstructionId}`)).status()).toBe(200);

    const page = await adminContext.newPage();
    await page.goto('/admin/users', { waitUntil: 'networkidle' });
    const user = page.getByRole('row').filter({ hasText: username });
    await user.getByRole('button', { name: 'Delete account' }).click();

    const warning = page.getByRole('alert').filter({ hasText: groupName });
    await expect(warning).toContainText(instructionName);
    await expect(warning).toContainText('Public readers');
    await expect(warning).toContainText(remainingGroupName);
    await expect(warning).toContainText(`Membership Instruction ${suffix}`);
    await expect(warning).toContainText(`deletion_member_${suffix}`);
    await expect(warning).toContainText(/access/i);

    await warning.getByRole('button', { name: 'Cancel' }).click();
    expect((await ownerContext.request.get(`/api/instructions/${instructionId}`)).status()).toBe(200);
    expect((await ownerContext.request.get(`/api/groups/${groupId}`)).status()).toBe(200);

    await user.getByRole('button', { name: 'Delete account' }).click();
    await page.getByRole('button', { name: 'Permanently delete User' }).click();

    await expect(page.getByRole('row').filter({ hasText: username })).toHaveCount(0);
    expect((await ownerContext.request.get('/api/auth/get-session')).status()).toBe(200);
    expect(await (await ownerContext.request.get('/api/auth/get-session')).json()).toBeNull();
    expect((await memberContext.request.get(`/api/instructions/${instructionId}`)).status()).toBe(404);
    expect((await memberContext.request.get(`/api/groups/${groupId}`)).status()).toBe(404);
    const remainingGroup = await adminContext.request.get(`/api/groups/${remainingGroupId}`);
    expect(remainingGroup.status()).toBe(200);
    expect((await remainingGroup.json() as {
      members: Array<{ username: string }>;
    }).members.map(member => member.username)).not.toContain(username);
    expect((await ownerContext.request.get(`/api/instructions/${membershipInstructionId}`)).status()).toBe(404);
  } finally {
    await adminContext.close();
    await ownerContext.close();
    await memberContext.close();
  }
});

test('Users can review, cancel, and confirm deletion of only their own account', async ({ browser }) => {
  const suffix = Date.now();
  const adminContext = await browser.newContext();
  const userContext = await browser.newContext();
  const memberContext = await browser.newContext();
  const anonymousContext = await browser.newContext();

  try {
    if (adminUsername)
      await signInAsAdmin(adminContext);
    else
      adminUsername = await registerUser(adminContext, 'admin', suffix, true);
    const username = await registerUser(userContext, 'self_delete', suffix);
    const memberUsername = await registerUser(memberContext, 'self_member', suffix);
    const adminSession = await adminContext.request.get('/api/auth/get-session');
    const adminId = (await adminSession.json() as { user: { id: string } }).user.id;

    const groupName = `Self Delete Group ${suffix}`;
    const groupResponse = await userContext.request.post('/api/groups', {
      data: { name: groupName },
    });
    expect(groupResponse.status(), await groupResponse.text()).toBe(201);
    const groupId = (await groupResponse.json() as { id: string }).id;
    const memberResponse = await userContext.request.post(`/api/groups/${groupId}/members`, {
      data: { username: memberUsername },
    });
    expect(memberResponse.status(), await memberResponse.text()).toBe(201);

    const instructionName = `Self Delete Instruction ${suffix}`;
    const instructionResponse = await userContext.request.post('/api/instructions', {
      data: { yaml: `name: ${instructionName}\nsteps:\n  - text: Owned content\n` },
    });
    expect(instructionResponse.status(), await instructionResponse.text()).toBe(201);
    const instructionId = (await instructionResponse.json() as { id: string }).id;
    const grantsResponse = await userContext.request.patch(`/api/instructions/${instructionId}/sharing`, {
      data: {
        public: { view: true, edit: false, duplicate: false },
        groups: {
          [groupId]: { view: true, edit: false, duplicate: false },
        },
      },
    });
    expect(grantsResponse.status(), await grantsResponse.text()).toBe(200);

    const membershipGroupName = `Self Delete Membership Group ${suffix}`;
    const membershipGroupResponse = await adminContext.request.post('/api/groups', {
      data: { name: membershipGroupName },
    });
    expect(membershipGroupResponse.status(), await membershipGroupResponse.text()).toBe(201);
    const membershipGroupId = (await membershipGroupResponse.json() as { id: string }).id;
    const addToMembershipGroup = await adminContext.request.post(`/api/groups/${membershipGroupId}/members`, {
      data: { username },
    });
    expect(addToMembershipGroup.status(), await addToMembershipGroup.text()).toBe(201);

    const membershipInstructionName = `Self Delete Membership Instruction ${suffix}`;
    const membershipInstructionResponse = await adminContext.request.post('/api/instructions', {
      data: { yaml: `name: ${membershipInstructionName}\nsteps:\n  - text: Membership access\n` },
    });
    expect(membershipInstructionResponse.status(), await membershipInstructionResponse.text()).toBe(201);
    const membershipInstructionId = (await membershipInstructionResponse.json() as { id: string }).id;
    const membershipGrant = await adminContext.request.patch(`/api/instructions/${membershipInstructionId}/sharing`, {
      data: {
        groups: {
          [membershipGroupId]: { view: true, edit: false, duplicate: false },
        },
      },
    });
    expect(membershipGrant.status(), await membershipGrant.text()).toBe(200);

    expect((await anonymousContext.request.get('/api/account/deletion-impact')).status()).toBe(401);
    expect((await anonymousContext.request.delete('/api/account')).status()).toBe(401);
    expect((await userContext.request.delete(`/api/account/${adminId}`)).status()).toBe(404);
    expect(await (await adminContext.request.get('/api/auth/get-session')).json()).toMatchObject({
      user: { id: adminId },
    });

    const page = await userContext.newPage();
    await page.goto('/account', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Erase my account' }).click();

    const warning = page.getByRole('alert').filter({ hasText: groupName });
    await expect(warning).toContainText(instructionName);
    await expect(warning).toContainText('Public readers');
    await expect(warning).toContainText(memberUsername);
    await expect(warning).toContainText(membershipGroupName);
    await expect(warning).toContainText(membershipInstructionName);
    await expect(warning).toContainText(/access/i);

    await warning.getByRole('button', { name: 'Cancel' }).click();
    expect((await userContext.request.get('/api/auth/get-session')).status()).toBe(200);
    expect((await userContext.request.get(`/api/instructions/${instructionId}`)).status()).toBe(200);
    expect((await userContext.request.get(`/api/groups/${groupId}`)).status()).toBe(200);

    await page.getByRole('button', { name: 'Erase my account' }).click();
    await page.getByRole('button', { name: 'Permanently erase my account' }).click();
    await expect(page).toHaveURL(/\/login$/);

    expect(await (await userContext.request.get('/api/auth/get-session')).json()).toBeNull();
    expect((await memberContext.request.get(`/api/instructions/${instructionId}`)).status()).toBe(404);
    expect((await memberContext.request.get(`/api/groups/${groupId}`)).status()).toBe(404);
    const remainingGroup = await adminContext.request.get(`/api/groups/${membershipGroupId}`);
    expect(remainingGroup.status(), await remainingGroup.text()).toBe(200);
    expect((await remainingGroup.json() as {
      members: Array<{ username: string }>;
    }).members.map(member => member.username)).not.toContain(username);
    expect((await userContext.request.get(`/api/instructions/${membershipInstructionId}`)).status()).toBe(404);
    expect(await (await adminContext.request.get('/api/auth/get-session')).json()).toMatchObject({
      user: { id: adminId },
    });
  } finally {
    await adminContext.close();
    await userContext.close();
    await memberContext.close();
    await anonymousContext.close();
  }
});

test('Group Owners must transfer or delete before leaving, and Group deletion preserves unrelated access', async ({ browser }) => {
  const suffix = Date.now();
  const ownerContext = await browser.newContext();
  const memberContext = await browser.newContext();
  const otherGroupOwnerContext = await browser.newContext();
  const instructionOwnerContext = await browser.newContext();

  try {
    await registerUser(ownerContext, 'group_owner', suffix);
    const memberUsername = await registerUser(memberContext, 'group_member', suffix);
    await registerUser(otherGroupOwnerContext, 'other_owner', suffix);
    await registerUser(instructionOwnerContext, 'inst_owner', suffix);
    const memberSession = await memberContext.request.get('/api/auth/get-session');
    const memberId = (await memberSession.json() as { user: { id: string } }).user.id;

    const groupName = `Lifecycle Group ${suffix}`;
    const groupResponse = await ownerContext.request.post('/api/groups', {
      data: { name: groupName },
    });
    expect(groupResponse.status(), await groupResponse.text()).toBe(201);
    const groupId = (await groupResponse.json() as { id: string }).id;
    const addToGroup = await ownerContext.request.post(`/api/groups/${groupId}/members`, {
      data: { username: memberUsername },
    });
    expect(addToGroup.status(), await addToGroup.text()).toBe(201);

    const otherGroupResponse = await otherGroupOwnerContext.request.post('/api/groups', {
      data: { name: `Unrelated Group ${suffix}` },
    });
    expect(otherGroupResponse.status(), await otherGroupResponse.text()).toBe(201);
    const otherGroupId = (await otherGroupResponse.json() as { id: string }).id;
    const addToOtherGroup = await otherGroupOwnerContext.request.post(`/api/groups/${otherGroupId}/members`, {
      data: { username: memberUsername },
    });
    expect(addToOtherGroup.status(), await addToOtherGroup.text()).toBe(201);

    const instructionName = `Unrelated Instruction ${suffix}`;
    const instructionResponse = await instructionOwnerContext.request.post('/api/instructions', {
      data: { yaml: `name: ${instructionName}\nsteps:\n  - text: Preserve this Instruction\n` },
    });
    expect(instructionResponse.status(), await instructionResponse.text()).toBe(201);
    const instructionId = (await instructionResponse.json() as { id: string }).id;
    const grants = await instructionOwnerContext.request.patch(`/api/instructions/${instructionId}/sharing`, {
      data: {
        public: { view: true, edit: false, duplicate: false },
        groups: {
          [groupId]: { view: true, edit: false, duplicate: false },
          [otherGroupId]: { view: true, edit: true, duplicate: false },
        },
      },
    });
    expect(grants.status(), await grants.text()).toBe(200);

    const ownerPage = await ownerContext.newPage();
    await ownerPage.goto(`/groups/${groupId}`, { waitUntil: 'networkidle' });
    await ownerPage.getByRole('button', { name: 'Delete Group' }).click();
    const warning = ownerPage.getByRole('alert');
    await expect(warning).toContainText(memberUsername);
    await expect(warning).toContainText(instructionName);
    await expect(warning).toContainText(/access/i);
    await warning.getByRole('button', { name: 'Cancel' }).click();

    const ownerLeave = await ownerContext.request.delete(`/api/groups/${groupId}/leave`);
    expect(ownerLeave.status()).toBe(409);

    const transfer = await ownerContext.request.post(`/api/groups/${groupId}/ownership`, {
      data: { userId: memberId },
    });
    expect(transfer.status(), await transfer.text()).toBe(200);
    const formerOwnerLeave = await ownerContext.request.delete(`/api/groups/${groupId}/leave`);
    expect(formerOwnerLeave.status(), await formerOwnerLeave.text()).toBe(204);

    const deletedGroup = await memberContext.request.delete(`/api/groups/${groupId}`);
    expect(deletedGroup.status(), await deletedGroup.text()).toBe(204);
    const stillAvailable = await memberContext.request.get(`/api/instructions/${instructionId}`);
    expect(stillAvailable.status(), await stillAvailable.text()).toBe(200);
    expect(await stillAvailable.json()).toMatchObject({
      permissions: { view: true, edit: true },
    });
    expect((await memberContext.request.get(`/api/groups/${groupId}`)).status()).toBe(404);
  } finally {
    await ownerContext.close();
    await memberContext.close();
    await otherGroupOwnerContext.close();
    await instructionOwnerContext.close();
  }
});

test('the sole instance administrator can delete their account without promoting another User', async ({ browser }) => {
  const suffix = Date.now();
  const adminContext = await browser.newContext();
  const nextUserContext = await browser.newContext();

  try {
    await signInAsAdmin(adminContext);
    const page = await adminContext.newPage();
    await page.goto('/admin/users', { waitUntil: 'networkidle' });
    const adminRow = page.getByRole('row').filter({ hasText: `@${adminUsername}` });
    await adminRow.getByRole('button', { name: 'Delete account' }).click();
    await page.getByRole('button', { name: 'Permanently delete User' }).click();
    await expect(page).toHaveURL(/\/login$/);

    expect(await (await adminContext.request.get('/api/auth/get-session')).json()).toBeNull();
    await registerUser(nextUserContext, 'next_user', suffix);
    const nextSession = await nextUserContext.request.get('/api/auth/get-session');
    expect(await nextSession.json()).toMatchObject({
      user: { role: 'user' },
    });
  } finally {
    await adminContext.close();
    await nextUserContext.close();
  }
});
