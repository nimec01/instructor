import { expect, test } from '@playwright/test';

test('provides persistent desktop navigation with locale-aware active destinations', async ({ page }) => {
  await page.goto('/instructions', { waitUntil: 'networkidle' });

  const navigation = page.getByRole('navigation', { name: 'Primary navigation' });
  const instructionsLink = navigation.getByRole('link', { name: 'Instruction overview' });
  const groupsLink = navigation.getByRole('link', { name: 'Sharing Groups' });

  await expect(page.getByRole('banner').getByRole('heading', { name: 'Instructions' })).toBeVisible();
  await expect(page.getByRole('banner').getByRole('button', { name: 'Collapse sidebar' })).toBeVisible();
  await expect(page.locator('.drawer-side')).toHaveCSS('z-index', '40');
  await expect(instructionsLink).toHaveAttribute('aria-current', 'page');
  await expect(navigation.getByRole('link')).toHaveCount(2);
  await expect(page.getByRole('banner').getByRole('link', { name: 'New Instruction' })).toBeVisible();

  await page.getByRole('banner').getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect(instructionsLink).toBeVisible();
  await expect(instructionsLink).toHaveAttribute('title', 'Instruction overview');
  await expect(page.getByRole('banner').getByRole('button', { name: 'Expand sidebar' })).toBeVisible();

  await groupsLink.click();
  await expect(page).toHaveURL('/groups');
  await expect(page.getByRole('banner').getByRole('heading', { name: 'Sharing Groups' })).toBeVisible();
  await expect(groupsLink).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('banner').getByRole('link', { name: 'New Instruction' })).toHaveCount(0);

  await page.goto('/groups/missing-group');
  await expect(groupsLink).toHaveAttribute('aria-current', 'page');
  await page.reload();
  await expect(page.getByRole('banner').getByRole('button', { name: 'Expand sidebar' })).toBeVisible();

  await page.goto('/de/instructions');
  const germanNavigation = page.getByRole('navigation', { name: 'Hauptnavigation' });
  await germanNavigation.getByRole('link', { name: 'Freigabegruppen' }).click();
  await expect(page).toHaveURL('/de/groups');
  await expect(germanNavigation.getByRole('link', { name: 'Freigabegruppen' })).toHaveAttribute('aria-current', 'page');
});

test('highlights Instructions on localized create and edit routes', async ({ page }) => {
  const instructionsLink = page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Anleitungsübersicht' });

  for (const path of ['/de/instruction/new', '/de/instruction/example/edit']) {
    await page.goto(path, { waitUntil: 'networkidle' });
    await expect(instructionsLink).toHaveAttribute('aria-current', 'page');
  }
});

test('opens a narrow-screen navigation drawer and dismisses it on outside click, Escape, and navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/instructions', { waitUntil: 'networkidle' });

  const navigation = page.getByRole('navigation', { name: 'Primary navigation' });
  await expect(navigation).toBeHidden();

  const openButton = page.getByRole('button', { name: 'Open navigation menu' });
  await expect(openButton).toHaveAttribute('aria-expanded', 'false');
  await openButton.click();
  await expect(openButton).toHaveAttribute('aria-expanded', 'true');
  await expect(navigation).toBeVisible();
  await expect(navigation.getByRole('link', { name: 'Instruction overview' })).toBeVisible();

  await page.mouse.click(360, 400);
  await expect(navigation).toBeHidden();

  await openButton.click();
  await page.keyboard.press('Escape');
  await expect(navigation).toBeHidden();

  await openButton.click();
  await navigation.getByRole('link', { name: 'Sharing Groups' }).click();
  await expect(page).toHaveURL('/groups');
  await expect(navigation).toBeHidden();
});

test('keeps desktop navigation visible while the Instruction overview scrolls', async ({ page }) => {
  const suffix = Date.now();
  const instructionIds: string[] = [];
  const instructionNames = Array.from({ length: 15 }, (_, index) => `Shell Scroll ${suffix} ${index}`);

  try {
    for (const name of instructionNames) {
      const response = await page.request.post('/api/instructions', {
        data: {
          yaml: `name: ${name}
steps:
  - text: Scroll test step
`,
        },
      });
      expect(response.ok()).toBeTruthy();
      const instruction = await response.json() as { id: string };
      instructionIds.push(instruction.id);
    }

    await page.setViewportSize({ width: 1280, height: 500 });
    await page.goto('/instructions', { waitUntil: 'networkidle' });
    await page.getByRole('heading', {
      name: instructionNames.at(-1),
      exact: true,
    }).scrollIntoViewIfNeeded();

    await expect(page.getByRole('banner').getByRole('heading', { name: 'Instructions' })).toBeInViewport();
    await expect(
      page.getByRole('navigation', { name: 'Primary navigation' })
        .getByRole('link', { name: 'Instruction overview' }),
    ).toBeInViewport();
  } finally {
    await Promise.all(instructionIds.map(id => page.request.delete(`/api/instructions/${id}`)));
  }
});
