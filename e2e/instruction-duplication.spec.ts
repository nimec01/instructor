import type { Page } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { load } from 'js-yaml';

interface E2eInstruction {
  name: string;
  type?: string;
  tags?: string[];
  tools?: string[];
  estimated_duration?: string;
  ingredients?: string[];
  steps: Array<{
    text: string;
    duration?: string;
    image?: string;
    video?: string;
    group?: string;
    optional?: boolean;
    sync_end?: boolean;
  }>;
}

async function expectMediaUploadCompletes(page: Page) {
  const response = await page.waitForResponse(response =>
    response.request().method() === 'POST'
    && /\/api\/media\/[^/]+\/complete$/.test(new URL(response.url()).pathname),
  );
  expect(response.ok()).toBeTruthy();
}

async function allowCrossOriginS3Requests(page: Page) {
  await page.route('**/*', async (route) => {
    const request = route.request();
    const origin = request.headers().origin;
    if (!origin || new URL(request.url()).origin === origin) {
      await route.continue();
      return;
    }

    if (request.method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': origin,
          'access-control-allow-methods': 'GET, HEAD, PUT, OPTIONS',
          'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? '*',
        },
      });
      return;
    }

    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        'access-control-allow-origin': origin,
      },
    });
  });
}

async function getInstruction(page: Page, id: string) {
  const response = await page.request.get(`/api/instructions/${id}`);
  expect(response.ok()).toBeTruthy();
  const record = await response.json() as { yaml: string };
  return load(record.yaml) as E2eInstruction;
}

test('duplicates a complete recipe with independent media and plays its copied assets', async ({ page }) => {
  const suffix = Date.now();
  const name = `E2E Duplication ${suffix}`;
  const firstStep = `Prepare ingredients ${suffix}`;
  const secondStep = `Cook the recipe ${suffix}`;
  const originalIngredients = [`1 onion ${suffix}`, `2 tomatoes ${suffix}`];
  const editedIngredients = [`1 shallot ${suffix}`, `3 tomatoes ${suffix}`];
  let sourceId: string | undefined;
  let duplicateId: string | undefined;

  try {
    await page.goto('/instruction/new', { waitUntil: 'networkidle' });
    await allowCrossOriginS3Requests(page);
    await page.getByRole('button', { name: 'Recipe template' }).click();
    await page.getByLabel('Name').fill(name);
    await page.locator('[name="tags"]').fill('e2e, duplication');
    await page.getByRole('button', { name: 'Add tool' }).click();
    await page.getByRole('button', { name: 'Add tool' }).click();
    await page.getByRole('textbox', { name: 'Tool 1', exact: true }).fill('knife');
    await page.getByRole('textbox', { name: 'Tool 2', exact: true }).fill('pan');
    await page.locator('[name="estimated_duration"]').fill('20m');
    await page.getByRole('button', { name: 'Add ingredient' }).click();
    await page.getByRole('button', { name: 'Add ingredient' }).click();
    await page.getByRole('textbox', { name: 'Ingredient 1', exact: true }).fill(originalIngredients[0]!);
    await page.getByRole('textbox', { name: 'Ingredient 2', exact: true }).fill(originalIngredients[1]!);
    await page.locator('[name="step-text-0"]').fill(firstStep);
    await page.locator('[name="step-text-1"]').fill(secondStep);

    await page.getByRole('button', { name: 'Add ID' }).nth(1).click();
    await page.locator('[name="step-id-1"]').fill(`cook-${suffix}`);
    await page.getByRole('button', { name: 'Add duration' }).nth(1).click();
    await page.locator('[name="step-duration-1"]').fill('5m');
    await page.getByRole('button', { name: 'Add group' }).nth(1).click();
    await page.locator('[name="step-group-1"]').fill('prep');
    await page.getByRole('button', { name: 'Mark optional' }).nth(1).click();
    await page.getByRole('button', { name: 'Add sync end' }).nth(1).click();
    await page.getByRole('button', { name: 'Add media' }).first().click();

    const imageCompletePromise = expectMediaUploadCompletes(page);
    await page.locator('#step-media-0').setInputFiles({
      name: 'duplication-image.png',
      mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
    });
    await imageCompletePromise;

    await page.getByRole('button', { name: 'Add media' }).nth(1).click();
    const videoCompletePromise = expectMediaUploadCompletes(page);
    await page.locator('#step-media-1').setInputFiles({
      name: 'short-video.webm',
      mimeType: 'video/webm',
      buffer: await readFile(new URL('./fixtures/short-video.webm', import.meta.url)),
    });
    await videoCompletePromise;

    const createResponsePromise = page.waitForResponse(response =>
      response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/api/instructions',
    );
    await page.getByRole('button', { name: 'Save' }).click();
    const createResponse = await createResponsePromise;
    expect(createResponse.ok()).toBeTruthy();
    sourceId = (await createResponse.json() as { id: string }).id;

    const sourceInstruction = await getInstruction(page, sourceId);
    await page.goto(`/instruction/${sourceId}/edit`, { waitUntil: 'networkidle' });
    const duplicateResponsePromise = page.waitForResponse(response =>
      response.request().method() === 'POST'
      && new URL(response.url()).pathname === `/api/instructions/${sourceId}/duplicate`,
    );
    await page.getByRole('button', { name: 'Duplicate' }).click();
    const duplicateResponse = await duplicateResponsePromise;
    expect(duplicateResponse.ok()).toBeTruthy();
    duplicateId = (await duplicateResponse.json() as { id: string }).id;

    expect(duplicateId).not.toBe(sourceId);
    await expect(page).toHaveURL(new RegExp(`/instruction/${duplicateId}/edit$`));
    await expect(page.getByLabel('Name')).toHaveValue(`Copy of ${name}`);
    await expect(page.getByRole('textbox', { name: 'Ingredient 1', exact: true })).toHaveValue(originalIngredients[0]!);
    await expect(page.getByRole('textbox', { name: 'Ingredient 2', exact: true })).toHaveValue(originalIngredients[1]!);
    await expect(page.locator('[name="tags"]')).toHaveValue('e2e, duplication');
    await expect(page.getByRole('textbox', { name: 'Tool 1', exact: true })).toHaveValue('knife');
    await expect(page.getByRole('textbox', { name: 'Tool 2', exact: true })).toHaveValue('pan');
    await expect(page.locator('[name="estimated_duration"]')).toHaveValue('20m');
    await expect(page.locator('img[alt="Step media"]')).toBeVisible();
    await expect(page.locator('video').first()).toBeVisible();

    const duplicateInstruction = await getInstruction(page, duplicateId);
    expect(duplicateInstruction).toMatchObject({
      name: `Copy of ${name}`,
      type: 'recipe',
      tags: ['e2e', 'duplication'],
      tools: ['knife', 'pan'],
      estimated_duration: '20m',
      ingredients: originalIngredients,
      steps: [
        {
          text: firstStep,
        },
        {
          id: `cook-${suffix}`,
          text: secondStep,
          duration: '5m',
          group: 'prep',
          optional: true,
          sync_end: true,
        },
      ],
    });
    expect(duplicateInstruction.steps[0]?.image).toBeTruthy();
    expect(duplicateInstruction.steps[0]?.image).not.toBe(sourceInstruction.steps[0]?.image);
    expect(duplicateInstruction.steps[1]?.video).toBeTruthy();
    expect(duplicateInstruction.steps[1]?.video).not.toBe(sourceInstruction.steps[1]?.video);

    await page.getByRole('textbox', { name: 'Ingredient 1', exact: true }).fill(editedIngredients[0]!);
    await page.getByRole('textbox', { name: 'Ingredient 2', exact: true }).fill(editedIngredients[1]!);
    const updateResponsePromise = page.waitForResponse(response =>
      response.request().method() === 'PUT'
      && new URL(response.url()).pathname === `/api/instructions/${duplicateId}`,
    );
    await page.getByRole('button', { name: 'Save' }).click();
    const updateResponse = await updateResponsePromise;
    expect(updateResponse.ok()).toBeTruthy();

    await page.goto(`/instruction/${duplicateId}/edit`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('textbox', { name: 'Ingredient 1', exact: true })).toHaveValue(editedIngredients[0]!);
    await expect(page.getByRole('textbox', { name: 'Ingredient 2', exact: true })).toHaveValue(editedIngredients[1]!);
    const editedDuplicate = await getInstruction(page, duplicateId);
    expect(editedDuplicate).toMatchObject({
      name: `Copy of ${name}`,
      type: 'recipe',
      tags: ['e2e', 'duplication'],
      tools: ['knife', 'pan'],
      estimated_duration: '20m',
      ingredients: editedIngredients,
      steps: [
        { text: firstStep },
        {
          id: `cook-${suffix}`,
          text: secondStep,
          duration: '5m',
          group: 'prep',
          optional: true,
          sync_end: true,
        },
      ],
    });
    expect(editedDuplicate.steps[0]?.image).toBe(duplicateInstruction.steps[0]?.image);
    expect(editedDuplicate.steps[1]?.video).toBe(duplicateInstruction.steps[1]?.video);

    const unchangedSource = await getInstruction(page, sourceId);
    expect(unchangedSource.name).toBe(name);
    expect(unchangedSource.ingredients).toEqual(originalIngredients);

    const deleteSourceResponse = await page.request.delete(`/api/instructions/${sourceId}`);
    expect(deleteSourceResponse.ok()).toBeTruthy();
    sourceId = undefined;

    await page.goto(`/instruction/${duplicateId}`, { waitUntil: 'networkidle' });
    const checklist = page.getByRole('checkbox');
    await expect(checklist).toHaveCount(4);
    const checklistCount = await checklist.count();
    for (let index = 0; index < checklistCount; index++) {
      await checklist.nth(index).check();
      await expect(checklist.nth(index)).toBeChecked();
    }
    await page.getByRole('button', { name: 'Start' }).click();
    const playbackImage = page.locator(`img[alt="${firstStep}"]`);
    await expect(playbackImage).toBeVisible();
    await expect.poll(() => playbackImage.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

    const videoResponsePromise = page.waitForResponse(response =>
      response.request().resourceType() === 'media'
      && response.status() >= 200
      && response.status() < 300,
    );
    await page.getByRole('button', { name: 'Complete step' }).click();
    const playbackVideo = page.locator('video');
    await expect(playbackVideo).toBeVisible();
    const videoResponse = await videoResponsePromise;
    expect(videoResponse.ok()).toBeTruthy();
    expect(videoResponse.headers()['content-type']).toContain('video/webm');
  } finally {
    if (duplicateId)
      await page.request.delete(`/api/instructions/${duplicateId}`);
    if (sourceId)
      await page.request.delete(`/api/instructions/${sourceId}`);
  }
});
