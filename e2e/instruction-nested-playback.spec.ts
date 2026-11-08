import { expect, test } from '@playwright/test';

test('plays nested instruction steps in place between the parent steps', async ({ page }) => {
  const suffix = Date.now();
  const childName = `E2E Nested Child ${suffix}`;
  const parentName = `E2E Nested Parent ${suffix}`;
  const parentBefore = `Parent before ${suffix}`;
  const nestedFirst = `Nested first ${suffix}`;
  const nestedSecond = `Nested second ${suffix}`;
  const parentAfter = `Parent after ${suffix}`;

  const childResponse = await page.request.post('/api/instructions', {
    data: {
      yaml: `name: ${childName}
steps:
  - id: child-first-${suffix}
    text: ${nestedFirst}
  - id: child-second-${suffix}
    text: ${nestedSecond}
`,
    },
  });
  expect(childResponse.ok()).toBeTruthy();
  const child = await childResponse.json() as { id: string };
  let parentId: string | undefined;

  try {
    const parentResponse = await page.request.post('/api/instructions', {
      data: {
        yaml: `name: ${parentName}
steps:
  - id: parent-before-${suffix}
    text: ${parentBefore}
  - id: nested-${suffix}
    text: Start nested instruction
    instruction: ${child.id}
  - id: parent-after-${suffix}
    text: ${parentAfter}
`,
      },
    });
    expect(parentResponse.ok()).toBeTruthy();
    parentId = (await parentResponse.json() as { id: string }).id;

    await page.goto(`/instruction/${parentId}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Start' }).click();

    await expect(page.getByRole('heading', { name: parentBefore, exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Complete step' }).click();
    await expect(page.getByRole('heading', { name: nestedFirst, exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Complete step' }).click();
    await expect(page.getByRole('heading', { name: nestedSecond, exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Complete step' }).click();
    await expect(page.getByRole('heading', { name: parentAfter, exact: true })).toBeVisible();
  } finally {
    if (parentId)
      await page.request.delete(`/api/instructions/${parentId}`);
    await page.request.delete(`/api/instructions/${child.id}`);
  }
});
