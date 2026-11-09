import { expect, test } from '@playwright/test';

test('runs every concurrent branch timer and waits for every branch before continuing', async ({ page }) => {
  const suffix = Date.now();
  const name = `E2E Concurrent Group ${suffix}`;
  const before = `Before group ${suffix}`;
  const branchA = `Branch A ${suffix}`;
  const branchB = `Branch B ${suffix}`;
  const after = `After group ${suffix}`;
  let instructionId: string | undefined;

  try {
    const response = await page.request.post('/api/instructions', {
      data: {
        yaml: `name: ${name}
steps:
  - id: before-${suffix}
    text: ${before}
  - id: branch-a-${suffix}
    text: ${branchA}
    duration: 30s
    group: parallel-${suffix}
  - id: branch-b-${suffix}
    text: ${branchB}
    duration: 45s
    group: parallel-${suffix}
  - id: after-${suffix}
    text: ${after}
`,
      },
    });
    expect(response.ok()).toBeTruthy();
    instructionId = (await response.json() as { id: string }).id;

    await page.goto(`/instruction/${instructionId}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('heading', { name: before, exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Complete step' }).click();
    await expect(page.getByRole('heading', { name: branchA, exact: true })).toBeVisible();

    const tabs = page.getByRole('tab');
    const firstBranchTab = tabs.nth(0);
    const secondBranchTab = tabs.nth(1);
    await expect(firstBranchTab).toContainText('30s');
    await expect(secondBranchTab).toContainText('45s');
    const firstBranchCountdown = await firstBranchTab.locator('.badge').textContent();

    await secondBranchTab.click();
    await expect(page.getByRole('heading', { name: branchB, exact: true })).toBeVisible();
    await expect.poll(() => firstBranchTab.locator('.badge').textContent()).not.toBe(firstBranchCountdown);

    await page.getByRole('button', { name: 'Complete step' }).click();
    await expect(page.getByRole('heading', { name: branchA, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: after, exact: true })).toHaveCount(0);

    await page.getByRole('button', { name: 'Complete step' }).click();
    await expect(page.getByRole('heading', { name: after, exact: true })).toBeVisible();
  } finally {
    if (instructionId)
      await page.request.delete(`/api/instructions/${instructionId}`);
  }
});
