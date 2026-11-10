import { expect, test } from '@playwright/test';

test('allows anonymous Instruction access when the application-wide gate is disabled', async ({ request }) => {
  const authConfigResponse = await request.get('/api/auth/config');
  expect(authConfigResponse.status()).toBe(200);
  expect(await authConfigResponse.json()).toMatchObject({
    enabled: false,
    required: false,
  });

  const pageResponse = await request.get('/', { maxRedirects: 0 });
  expect(pageResponse.status()).toBe(200);

  const createResponse = await request.post('/api/instructions', {
    data: { yaml: 'name: Anonymous Instruction\nsteps:\n  - text: Public step\n' },
  });
  expect(createResponse.status(), await createResponse.text()).toBe(201);
  const instruction = await createResponse.json() as { id: string };

  try {
    expect((await request.get(`/api/instructions/${instruction.id}`)).status()).toBe(200);
    expect((await request.get('/api/instructions')).status()).toBe(200);
  } finally {
    await request.delete(`/api/instructions/${instruction.id}`);
  }
});
