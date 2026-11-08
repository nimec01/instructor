import { expect, test } from '@playwright/test';

test('shows all instructions and filters the overview by name and tag', async ({ page }) => {
  const suffix = Date.now();
  const sharedTag = `overview-shared-${suffix}`;
  const uniqueTag = `overview-unique-${suffix}`;
  const names = {
    soup: `Overview Red Soup ${suffix}`,
    bread: `Overview Blue Bread ${suffix}`,
    garden: `Overview Garden ${suffix}`,
  };
  const instructionIds: string[] = [];

  try {
    const instructions = [
      {
        name: names.soup,
        tags: [sharedTag, uniqueTag],
      },
      {
        name: names.bread,
        tags: [sharedTag],
      },
      {
        name: names.garden,
        tags: [`overview-garden-${suffix}`],
      },
    ];

    for (const instruction of instructions) {
      const response = await page.request.post('/api/instructions', {
        data: {
          yaml: `name: ${instruction.name}
tags:
${instruction.tags.map(tag => `  - ${tag}`).join('\n')}
steps:
  - text: Test step
`,
        },
      });
      expect(response.ok()).toBeTruthy();
      const created = await response.json() as { id: string };
      instructionIds.push(created.id);
    }

    await page.goto('/');
    for (const name of Object.values(names)) {
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    }

    const search = page.getByRole('textbox', { name: 'Search by name…' });
    await search.fill('Red Soup');
    await expect(page.getByRole('heading', { name: names.soup, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: names.bread, exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: names.garden, exact: true })).toHaveCount(0);

    await search.fill('');
    const sharedTagButton = page.getByRole('button', { name: sharedTag, exact: true });
    await sharedTagButton.click();
    await expect(sharedTagButton).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { name: names.soup, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: names.bread, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: names.garden, exact: true })).toHaveCount(0);
  } finally {
    await Promise.all(instructionIds.map(id => page.request.delete(`/api/instructions/${id}`)));
  }
});
