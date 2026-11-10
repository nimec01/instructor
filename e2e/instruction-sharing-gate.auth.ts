import type { BrowserContext } from '@playwright/test';
import { expect, test } from '@playwright/test';

async function registerUser(
  context: BrowserContext,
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
}

test('public Instructions require a signed-in User when the application-wide gate is enabled', async ({ browser }) => {
  const suffix = Date.now();
  const owner = await browser.newContext();
  const signedInUser = await browser.newContext();
  const visitor = await browser.newContext();
  let instructionId: string | undefined;

  try {
    await registerUser(owner, 'gate_owner', suffix, true);
    await registerUser(signedInUser, 'gate_reader', suffix);

    const created = await owner.request.post('/api/instructions', {
      data: { yaml: 'name: Gated Public Instruction\nsteps:\n  - text: Signed-in readers only\n' },
    });
    expect(created.status(), await created.text()).toBe(201);
    instructionId = (await created.json() as { id: string }).id;

    const sharing = await owner.request.patch(`/api/instructions/${instructionId}/sharing`, {
      data: {
        public: { view: true, edit: false, duplicate: false },
      },
    });
    expect(sharing.status(), await sharing.text()).toBe(200);

    const signedInList = await signedInUser.request.get('/api/instructions');
    expect((await signedInList.json() as Array<{ id: string }>).map(record => record.id)).toContain(instructionId);
    expect((await signedInUser.request.get(`/api/instructions/${instructionId}`)).status()).toBe(200);

    expect((await visitor.request.get('/api/instructions')).status()).toBe(401);
    expect((await visitor.request.get(`/api/instructions/${instructionId}`)).status()).toBe(401);
  } finally {
    if (instructionId)
      await owner.request.delete(`/api/instructions/${instructionId}`);
    await owner.close();
    await signedInUser.close();
    await visitor.close();
  }
});
