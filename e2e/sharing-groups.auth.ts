import type { BrowserContext } from '@playwright/test';
import { expect, test } from '@playwright/test';

async function registerUser(
  context: BrowserContext,
  username: string,
  name: string,
  suffix: number,
  bootstrap: boolean = false,
): Promise<string> {
  const response = await context.request.post('/api/auth/sign-up/email', {
    data: {
      ...(bootstrap && { bootstrapToken: 'e2e-bootstrap-token' }),
      email: `${username}_${suffix}@example.test`,
      name,
      password: 'a-safe-e2e-password',
      username: `${username}_${suffix}`,
    },
  });
  expect(response.status(), await response.text()).toBe(200);

  const sessionResponse = await context.request.get('/api/auth/get-session');
  const session = await sessionResponse.json() as { user: { id: string } };
  return session.user.id;
}

test('creates and administers Sharing Groups with separate membership and Instruction access', async ({ browser }) => {
  const suffix = Date.now();
  const adminContext = await browser.newContext();
  const ownerContext = await browser.newContext();
  const managerContext = await browser.newContext();
  const requesterContext = await browser.newContext();
  const memberContext = await browser.newContext();

  try {
    await registerUser(adminContext, 'admin', 'Instance Administrator', suffix, true);
    const ownerId = await registerUser(ownerContext, 'group_owner', 'Group Owner', suffix);
    const managerId = await registerUser(managerContext, 'manager', 'Group Manager', suffix);
    await registerUser(requesterContext, 'requester', 'Group Requester', suffix);
    const memberId = await registerUser(memberContext, 'member', 'Group Member', suffix);

    const defaultPolicy = await adminContext.request.get('/api/admin/sharing-groups/settings');
    expect(await defaultPolicy.json()).toMatchObject({ groupCreationPolicy: 'any-user' });

    const page = await ownerContext.newPage();
    const groupName = `E2E Sharing Group ${suffix}`;
    await page.goto('/instructions', { waitUntil: 'networkidle' });
    const navigation = page.getByRole('navigation', { name: 'Primary navigation' });
    const groupsLink = navigation.getByRole('link', { name: 'Sharing Groups' });
    await expect(navigation.getByRole('link')).toHaveCount(2);
    await groupsLink.click();
    await expect(page).toHaveURL('/groups');
    await expect(groupsLink).toHaveAttribute('aria-current', 'page');
    await page.goto('/de/instructions', { waitUntil: 'networkidle' });
    const germanNavigation = page.getByRole('navigation', { name: 'Hauptnavigation' });
    const germanGroupsLink = germanNavigation.getByRole('link', { name: 'Freigabegruppen' });
    await germanGroupsLink.click();
    await expect(page).toHaveURL('/de/groups');
    await expect(germanGroupsLink).toHaveAttribute('aria-current', 'page');
    await page.goto('/groups', { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: 'Create group' }).click();
    await expect(page).toHaveURL('/groups/new');
    await page.waitForLoadState('networkidle');
    await page.getByLabel('Group name').fill(groupName);
    await page.getByLabel('Description').fill('A group created for an end-to-end test.');
    const createResponsePromise = page.waitForResponse(response =>
      response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/api/groups',
    );
    await page.getByRole('button', { name: 'Create group' }).click();
    const createResponse = await createResponsePromise;
    expect(createResponse.status()).toBe(201);
    const groupId = (await createResponse.json() as { id: string }).id;

    await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`));
    await expect(page.getByRole('heading', { name: groupName })).toBeVisible();
    await expect(page.getByRole('listitem').getByText('Owner', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add member' })).toBeVisible();

    const ownerDetailsResponse = await ownerContext.request.get(`/api/groups/${groupId}`);
    expect(await ownerDetailsResponse.json()).toMatchObject({
      isOwner: true,
      memberRole: 'owner',
      members: [
        { userId: ownerId, role: 'owner' },
      ],
    });

    const managerAdded = await ownerContext.request.post(`/api/groups/${groupId}/members`, {
      data: { username: `manager_${suffix}` },
    });
    expect(managerAdded.status()).toBe(201);
    const promoted = await ownerContext.request.put(`/api/groups/${groupId}/members/${managerId}`, {
      data: { role: 'manager' },
    });
    expect(promoted.status()).toBe(200);
    const demoted = await ownerContext.request.put(`/api/groups/${groupId}/members/${managerId}`, {
      data: { role: 'member' },
    });
    expect(demoted.status()).toBe(200);
    const rePromoted = await ownerContext.request.put(`/api/groups/${groupId}/members/${managerId}`, {
      data: { role: 'manager' },
    });
    expect(rePromoted.status()).toBe(200);

    const invited = await managerContext.request.post(`/api/groups/${groupId}/members`, {
      data: { username: `member_${suffix}` },
    });
    expect(invited.status()).toBe(201);
    const managerPromotion = await managerContext.request.put(`/api/groups/${groupId}/members/${memberId}`, {
      data: { role: 'manager' },
    });
    expect(managerPromotion.status()).toBe(403);

    const policyUpdate = await adminContext.request.put('/api/admin/sharing-groups/settings', {
      data: { groupCreationPolicy: 'admins-only' },
    });
    expect(policyUpdate.status()).toBe(200);
    const deniedCreation = await ownerContext.request.post('/api/groups', {
      data: { name: `Denied Group ${suffix}` },
    });
    expect(deniedCreation.status()).toBe(403);
    const adminCreated = await adminContext.request.post('/api/groups', {
      data: { name: `Administrator Group ${suffix}` },
    });
    expect(adminCreated.status()).toBe(201);
    const adminGroupId = (await adminCreated.json() as { id: string }).id;
    const addedToSecondGroup = await adminContext.request.post(`/api/groups/${adminGroupId}/members`, {
      data: { username: `requester_${suffix}` },
    });
    expect(addedToSecondGroup.status()).toBe(201);

    const detailsBeforeJoin = await managerContext.request.get(`/api/groups/${groupId}`);
    const managerDetails = await detailsBeforeJoin.json() as {
      joinRequests: Array<{ id: string; userId: string }>;
      isOwner: boolean;
    };
    expect(managerDetails.isOwner).toBe(false);
    expect(managerDetails.joinRequests).toEqual([]);

    const settingsUpdate = await managerContext.request.put(`/api/groups/${groupId}`, {
      data: {
        name: groupName,
        description: 'A group created for an end-to-end test.',
        directoryVisible: false,
        joinRequestsEnabled: true,
      },
    });
    expect(settingsUpdate.status()).toBe(200);

    const requesterGroups = await requesterContext.request.get('/api/groups');
    expect(await requesterGroups.text()).not.toContain(groupName);
    const publicDetails = await requesterContext.request.get(`/api/groups/${groupId}`);
    const publicGroup = await publicDetails.json() as Record<string, unknown>;
    expect(publicGroup).toMatchObject({
      name: groupName,
      isMember: false,
      canRequestJoin: true,
    });
    expect(publicGroup).not.toHaveProperty('members');
    expect(publicGroup).not.toHaveProperty('settings');

    const joinRequest = await requesterContext.request.post(`/api/groups/${groupId}/requests`, {
      data: {},
    });
    expect(joinRequest.status()).toBe(201);
    const pendingDetails = await managerContext.request.get(`/api/groups/${groupId}`);
    const pendingRequestId = (await pendingDetails.json() as { joinRequests: Array<{ id: string }> }).joinRequests[0]?.id;
    expect(pendingRequestId).toBeTruthy();

    const managerCannotPromote = await managerContext.request.put(`/api/groups/${groupId}/members/${ownerId}`, {
      data: { role: 'member' },
    });
    expect(managerCannotPromote.status()).toBe(403);
    const managerCannotDelete = await managerContext.request.delete(`/api/groups/${groupId}`);
    expect(managerCannotDelete.status()).toBe(403);

    const approval = await managerContext.request.put(`/api/groups/${groupId}/requests/${pendingRequestId}`, {
      data: { decision: 'approve' },
    });
    expect(approval.status()).toBe(200);
    expect(await (await requesterContext.request.get(`/api/groups/${groupId}`)).json()).toMatchObject({
      isMember: true,
      memberRole: 'member',
    });
    const requesterGroupIds = (await (await requesterContext.request.get('/api/groups')).json() as Array<{ id: string }>)
      .map(group => group.id);
    expect(requesterGroupIds).toContain(groupId);
    expect(requesterGroupIds).toContain(adminGroupId);

    const privateInstruction = await memberContext.request.post('/api/instructions', {
      data: { yaml: 'name: Private Instruction\nsteps:\n  - text: Owner-only content\n' },
    });
    expect(privateInstruction.status()).toBe(201);
    const instructionId = (await privateInstruction.json() as { id: string }).id;
    expect((await managerContext.request.get(`/api/instructions/${instructionId}`)).status()).toBe(404);

    const transfer = await ownerContext.request.post(`/api/groups/${groupId}/ownership`, {
      data: { userId: managerId },
    });
    expect(transfer.status()).toBe(200);
    expect(await (await ownerContext.request.get(`/api/groups/${groupId}`)).json()).toMatchObject({
      memberRole: 'manager',
      isOwner: false,
    });

    const formerOwnerDelete = await ownerContext.request.delete(`/api/groups/${groupId}`);
    expect(formerOwnerDelete.status()).toBe(403);
    const newOwnerDelete = await managerContext.request.delete(`/api/groups/${groupId}`);
    expect(newOwnerDelete.status()).toBe(204);
    expect((await requesterContext.request.get(`/api/groups/${groupId}`)).status()).toBe(404);
  } finally {
    await adminContext.close();
    await ownerContext.close();
    await managerContext.close();
    await requesterContext.close();
    await memberContext.close();
  }
});

test('navigates to Sharing Groups from the narrow-screen drawer when signed in', async ({ browser }) => {
  const suffix = Date.now();
  const context = await browser.newContext();

  try {
    await registerUser(context, 'shell_user', 'Shell User', suffix, true);
    const page = await context.newPage();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/instructions', { waitUntil: 'networkidle' });

    const navigation = page.getByRole('navigation', { name: 'Primary navigation' });
    const openButton = page.getByRole('button', { name: 'Open navigation menu' });
    await openButton.click();
    await navigation.getByRole('link', { name: 'Sharing Groups' }).click();
    await expect(page).toHaveURL('/groups');
    await expect(navigation).toBeHidden();
  } finally {
    await context.close();
  }
});

test('provides return navigation from Sharing Group pages', async ({ page }) => {
  await page.goto('/groups');
  await expect(page.getByRole('link', { name: 'Back to Instructions' })).toHaveAttribute('href', '/instructions');

  await page.goto('/groups/new');
  await expect(page.getByRole('link', { name: 'Back to Sharing Groups' })).toHaveAttribute('href', '/groups');

  await page.goto('/groups/missing-group');
  await expect(page.getByRole('link', { name: 'Back to Sharing Groups' })).toHaveAttribute('href', '/groups');

  await page.goto('/admin/sharing-groups');
  await expect(page.locator('#main-content').getByRole('link', { name: 'Administrator settings' })).toHaveAttribute('href', '/admin');
});

test('searches the Sharing Group directory by name and syncs the query to the URL', async ({ browser }) => {
  const suffix = Date.now();
  const context = await browser.newContext();

  try {
    const authConfigResponse = await context.request.get('/api/auth/config');
    const authConfig = await authConfigResponse.json() as { bootstrapRequired: boolean };
    await registerUser(context, 'overview_search', 'Overview Search', suffix, authConfig.bootstrapRequired);

    const groupsResponse = await context.request.get('/api/groups');
    expect(groupsResponse.status(), await groupsResponse.text()).toBe(200);
    const groups = await groupsResponse.json() as Array<{ name: string; description: string }>;
    expect(groups.length).toBeGreaterThan(0);
    const group = groups[0]!;
    const query = group.name.toUpperCase();

    const page = await context.newPage();
    await page.goto('/groups?tab=overview');
    const search = page.getByRole('textbox', { name: 'Search by name…' });
    await expect(search).toBeVisible();
    await expect(page.getByRole('heading', { name: group.name, exact: true })).toBeVisible();

    await search.fill(query);
    await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(query);
    await expect(new URL(page.url()).searchParams.get('tab')).toBe('overview');
    await expect(page.getByRole('heading', { name: group.name, exact: true })).toBeVisible();

    await page.goto(`/groups?q=${encodeURIComponent(query)}`);
    await expect(search).toHaveValue(query);
    await expect(page.getByRole('heading', { name: group.name, exact: true })).toBeVisible();

    await search.fill(`No matching group ${suffix}`);
    await expect(page.getByRole('heading', { name: 'No matching Sharing Groups' })).toBeVisible();
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(search).toHaveValue('');
    await expect.poll(() => new URL(page.url()).searchParams.has('q')).toBe(false);
    await expect(page.getByRole('heading', { name: group.name, exact: true })).toBeVisible();
  } finally {
    await context.close();
  }
});
