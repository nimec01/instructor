import { expect, test } from '@playwright/test';

test('preserves search, tag, and duration filters in the URL', async ({ page }) => {
  const suffix = Date.now();
  const name = `URL Filter Test ${suffix}`;
  const tag = `url-filter-${suffix}`;
  const response = await page.request.post('/api/instructions', {
    data: {
      yaml: `name: ${name}
tags:
  - ${tag}
estimated_duration: 20m
steps:
  - text: Test step
`,
    },
  });
  const instruction = await response.json() as { id: string };

  try {
    await page.goto('/');
    const search = page.getByRole('textbox', { name: 'Search by name…' });
    await search.fill(name);
    await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(name);
    await expect(search).toHaveValue(name);
    await expect(search).toBeFocused();

    const tagButton = page.getByRole('button', { name: tag });
    await tagButton.click();
    await expect(tagButton).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('combobox', { name: 'Duration' }).selectOption('15to30');
    await expect.poll(() => {
      const { searchParams } = new URL(page.url());
      return [
        searchParams.get('q'),
        ...searchParams.getAll('tag'),
        searchParams.get('duration'),
      ].join('|');
    }).toBe(`${name}|${tag}|15to30`);

    await page.reload();

    await expect(page.getByRole('textbox', { name: 'Search by name…' })).toHaveValue(name);
    await expect(page.getByRole('button', { name: tag })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('combobox', { name: 'Duration' })).toHaveValue('15to30');
    await expect(page.getByRole('heading', { name })).toBeVisible();
  } finally {
    await page.request.delete(`/api/instructions/${instruction.id}`);
  }
});

test('confirms before discarding unsaved changes in the new editor', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.getByRole('main').getByRole('link', { name: 'Create Instruction' }).click();
  await page.waitForLoadState('networkidle');
  await page.getByRole('tab', { name: 'YAML' }).click();
  await expect(page.getByRole('textbox', { name: 'YAML' })).toBeVisible();
  await page.getByRole('tab', { name: 'Wizard' }).click();
  await page.getByLabel('Name').fill('Unsaved instruction');

  const cancelDialog = page.waitForEvent('dialog').then(async (dialog) => {
    const result = {
      type: dialog.type(),
      message: dialog.message(),
    };
    await dialog.dismiss();
    return result;
  });
  await page.getByRole('button', { name: 'Back' }).click();
  const cancelConfirmation = await cancelDialog;
  expect(cancelConfirmation.type).toBe('confirm');
  expect(cancelConfirmation.message).toMatch(/unsaved changes/i);
  await expect(page).toHaveURL(/\/instruction\/new$/);

  const acceptDialog = page.waitForEvent('dialog').then(async (dialog) => {
    const result = {
      type: dialog.type(),
      message: dialog.message(),
    };
    await dialog.accept();
    return result;
  });
  await page.getByRole('button', { name: 'Back' }).click();
  const acceptConfirmation = await acceptDialog;
  expect(acceptConfirmation.type).toBe('confirm');
  await expect(page).toHaveURL('/instructions');
});

test('confirms before reloading the new editor with unsaved changes', async ({ page }) => {
  await page.goto('/instruction/new', { waitUntil: 'networkidle' });
  await page.getByLabel('Name').fill('Unsaved instruction');

  const unloadDialogPromise = page.waitForEvent('dialog');
  await page.evaluate(() => setTimeout(() => window.location.reload(), 0));
  const unloadDialog = await unloadDialogPromise;
  expect(unloadDialog.type()).toBe('beforeunload');
  await unloadDialog.dismiss();
  await expect(page).toHaveURL(/\/instruction\/new$/);
  await expect(page.getByLabel('Name')).toHaveValue('Unsaved instruction');
});

test('supports arrow and edge-key navigation in the instruction editor tabs', async ({ page }) => {
  await page.goto('/instruction/new', { waitUntil: 'networkidle' });

  const wizardTab = page.getByRole('tab', { name: 'Wizard' });
  const yamlTab = page.getByRole('tab', { name: 'YAML' });
  const panel = page.getByRole('tabpanel');

  const wizardTabId = await wizardTab.getAttribute('id');
  await expect(wizardTab).toHaveAttribute('aria-selected', 'true');
  await expect(wizardTab).toHaveAttribute('aria-controls', /\S+/);
  await expect(wizardTab).toHaveAttribute('tabindex', '0');
  await expect(yamlTab).toHaveAttribute('aria-selected', 'false');
  await expect(yamlTab).toHaveAttribute('tabindex', '-1');
  await expect(panel).toHaveAttribute('aria-labelledby', wizardTabId ?? '');

  await wizardTab.focus();
  await page.keyboard.press('ArrowRight');
  await expect(yamlTab).toBeFocused();
  await expect(yamlTab).toHaveAttribute('aria-selected', 'true');
  await expect(panel).toHaveAttribute('aria-labelledby', await yamlTab.getAttribute('id') ?? '');

  await page.keyboard.press('ArrowRight');
  await expect(wizardTab).toBeFocused();

  await page.keyboard.press('ArrowLeft');
  await expect(yamlTab).toBeFocused();

  await page.keyboard.press('Home');
  await expect(wizardTab).toBeFocused();

  await page.keyboard.press('End');
  await expect(yamlTab).toBeFocused();
  await expect(yamlTab).toHaveAttribute('tabindex', '0');

  await page.keyboard.press('Home');
  await expect(wizardTab).toBeFocused();
  await expect(wizardTab).toHaveAttribute('aria-selected', 'true');
});

test('supports keyboard navigation through concurrent branches and playback steps', async ({ page }) => {
  const response = await page.request.post('/api/instructions', {
    data: {
      yaml: `name: Keyboard Playback Test
steps:
  - id: branch-a
    text: First branch
    group: parallel
  - id: branch-b
    text: Second branch
    group: parallel
`,
    },
  });
  const instruction = await response.json() as { id: string };

  try {
    await page.goto(`/instruction/${instruction.id}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Start' }).click();

    const branchTabs = page.getByRole('tablist', { name: 'Concurrent branches' });
    const firstBranchTab = branchTabs.getByRole('tab', { name: 'Branch 1' });
    const secondBranchTab = branchTabs.getByRole('tab', { name: 'Branch 2' });
    const panel = page.getByRole('tabpanel');
    await expect(firstBranchTab).toHaveAttribute('aria-selected', 'true');

    await firstBranchTab.focus();
    await page.keyboard.press('ArrowRight');
    await expect(secondBranchTab).toBeFocused();
    await expect(secondBranchTab).toHaveAttribute('aria-selected', 'true');
    await expect(secondBranchTab).toHaveAttribute('tabindex', '0');
    await expect(panel).toHaveAttribute('aria-labelledby', await secondBranchTab.getAttribute('id') ?? '');
    await expect(page.getByRole('heading', { name: 'Second branch' })).toBeVisible();

    await page.keyboard.press('ArrowRight');
    await expect(firstBranchTab).toBeFocused();
    await page.keyboard.press('Home');
    await expect(firstBranchTab).toBeFocused();
    await page.keyboard.press('End');
    await expect(secondBranchTab).toBeFocused();

    const firstStepButton = page.getByRole('button', { name: /1\. First branch/ });
    await firstStepButton.focus();
    await page.keyboard.press('Space');
    await expect(firstStepButton).toHaveAttribute('aria-current', 'step');
    await expect(page.getByRole('heading', { name: 'First branch' })).toBeVisible();
    await expect(page.getByRole('progressbar')).toHaveAttribute('value', '0');
  } finally {
    await page.request.delete(`/api/instructions/${instruction.id}`);
  }
});

test('opens the playback steps drawer as an accessible modal on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const response = await page.request.post('/api/instructions', {
    data: {
      yaml: `name: Mobile Playback Drawer Test
steps:
  - text: First step
`,
    },
  });
  const instruction = await response.json() as { id: string };

  try {
    await page.goto(`/instruction/${instruction.id}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Start' }).click();

    const trigger = page.getByRole('button', { name: 'Steps' });
    const drawer = page.getByRole('dialog', { name: 'Steps' });
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await trigger.click();

    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('heading', { name: 'Steps' })).toBeVisible();
    const drawerPanel = drawer.locator(':scope > div').last();
    await expect(drawerPanel).toHaveCSS('width', '390px');
    await expect(drawerPanel).toHaveCSS('height', '844px');
    await expect(drawer.getByRole('button', { name: 'Close', exact: true }).last()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(drawer).not.toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toBeFocused();

    await trigger.click();
    await page.mouse.click(375, 400);
    await expect(drawer).not.toBeVisible();
    await expect(trigger).toBeFocused();
  } finally {
    await page.request.delete(`/api/instructions/${instruction.id}`);
  }
});
