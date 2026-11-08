import { Buffer } from 'node:buffer';
import { expect, test } from '@playwright/test';

test('uploads image and video media and makes them available in playback', async ({ page }) => {
  const suffix = Date.now();
  const name = `E2E Media Playback ${suffix}`;
  let instructionId: string | undefined;

  try {
    await page.goto('/instruction/new', { waitUntil: 'networkidle' });
    // S3Mock omits bucket CORS; signed object requests still reach the container.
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
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('Text').fill('Prepare the first step');
    await page.getByRole('button', { name: 'Add media' }).first().click();

    const imageCompletePromise = page.waitForResponse(response =>
      response.request().method() === 'POST'
      && /\/api\/media\/[^/]+\/complete$/.test(new URL(response.url()).pathname),
    );
    await page.locator('#step-media-0').setInputFiles({
      name: 'e2e-image.png',
      mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
    });
    expect((await imageCompletePromise).ok()).toBeTruthy();
    await expect(page.locator('img[alt="Step media"]')).toBeVisible();

    await page.getByRole('button', { name: 'Add step' }).click();
    await page.getByLabel('Text').nth(1).fill('Prepare the second step');
    await page.getByRole('button', { name: 'Add media' }).nth(1).click();

    const videoCompletePromise = page.waitForResponse(response =>
      response.request().method() === 'POST'
      && /\/api\/media\/[^/]+\/complete$/.test(new URL(response.url()).pathname),
    );
    await page.locator('#step-media-1').setInputFiles({
      name: 'e2e-video.mp4',
      mimeType: 'video/mp4',
      buffer: Buffer.from([
        0x00,
        0x00,
        0x00,
        0x10,
        0x66,
        0x74,
        0x79,
        0x70,
        0x69,
        0x73,
        0x6F,
        0x6D,
        0x00,
        0x00,
        0x02,
        0x00,
      ]),
    });
    expect((await videoCompletePromise).ok()).toBeTruthy();
    await expect(page.locator('video').first()).toBeVisible();

    const saveResponsePromise = page.waitForResponse(response =>
      response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/api/instructions',
    );
    await page.getByRole('button', { name: 'Save' }).click();
    const saveResponse = await saveResponsePromise;
    expect(saveResponse.ok()).toBeTruthy();
    instructionId = (await saveResponse.json() as { id: string }).id;

    await page.goto(`/instruction/${instructionId}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Start' }).click();
    const playbackImage = page.locator('img[alt="Prepare the first step"]');
    await expect(playbackImage).toBeVisible();
    await expect.poll(() => playbackImage.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

    const videoResponsePromise = page.waitForResponse(response =>
      response.request().resourceType() === 'media',
    );
    await page.getByRole('button', { name: 'Complete step' }).click();
    const playbackVideo = page.locator('video');
    await expect(playbackVideo).toBeVisible();
    const videoResponse = await videoResponsePromise;
    expect(videoResponse.ok()).toBeTruthy();
    expect(videoResponse.headers()['content-type']).toContain('video/mp4');
  } finally {
    if (instructionId)
      await page.request.delete(`/api/instructions/${instructionId}`);
  }
});
