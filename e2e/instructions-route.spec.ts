import { expect, test } from '@playwright/test';

test('redirects to the localized instructions overview and preserves filters and navigation', async ({ page }) => {
  const suffix = Date.now();
  const sharedTag = `route-shared-${suffix}`;
  const uniqueTag = `route-unique-${suffix}`;
  const names = {
    soup: `Route Red Soup ${suffix}`,
    bread: `Route Blue Bread ${suffix}`,
    garden: `Route Garden ${suffix}`,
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
        tags: [`route-garden-${suffix}`],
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
    await expect(page).toHaveURL(/\/instructions$/);
    for (const name of Object.values(names)) {
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    }

    const search = page.locator('#instruction-search');
    await search.fill('Red Soup');
    await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe('Red Soup');
    await expect(page.getByRole('heading', { name: names.soup, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: names.bread, exact: true })).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole('heading', { name: names.soup, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: names.bread, exact: true })).toHaveCount(0);

    await search.fill('');
    const sharedTagButton = page.getByRole('button', { name: sharedTag, exact: true });
    await sharedTagButton.click();
    await expect.poll(() => new URL(page.url()).searchParams.get('tag')).toBe(sharedTag);
    await expect(page.getByRole('heading', { name: names.soup, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: names.bread, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: names.garden, exact: true })).toHaveCount(0);

    await page.goto('/de/');
    await expect(page).toHaveURL(/\/de\/instructions$/);

    await page.goto(`/de/?q=${encodeURIComponent('Red Soup')}`);
    expect(new URL(page.url()).pathname).toBe('/de/instructions');
    expect(new URL(page.url()).searchParams.get('q')).toBe('Red Soup');
    await expect(page.getByRole('heading', { name: names.soup, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: names.bread, exact: true })).toHaveCount(0);

    await page.locator(`a[href="/de/instruction/${instructionIds[0]}"]`).click();
    await expect(page).toHaveURL(new RegExp(`/de/instruction/${instructionIds[0]}$`));
  } finally {
    await Promise.all(instructionIds.map(id => page.request.delete(`/api/instructions/${id}`)));
  }
});
