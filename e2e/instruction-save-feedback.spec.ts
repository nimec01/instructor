import { expect, test } from '@playwright/test';

test('shows an edit save error and keeps the entered instruction available after failure', async ({ page }) => {
  await page.route('**/api/instructions', route => route.fulfill({ json: [] }));
  await page.route('**/api/instructions/known', (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({
        json: {
          id: 'known',
          instruction: {
            name: 'Existing Instruction',
            steps: [
              { id: 'step-1', text: 'Keep this step' },
            ],
          },
          yaml: `name: Existing Instruction
steps:
  - id: step-1
    text: Keep this step
`,
        },
      });
    }

    return route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Internal server detail' }),
    });
  });

  await page.goto('/instruction/known/edit');
  await page.getByLabel('Name').fill('Edited Instruction');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('alert').last()).toHaveText('Failed to save instruction. Please try again.');
  await expect(page).toHaveURL(/\/instruction\/known\/edit$/);
  await expect(page.getByLabel('Name')).toHaveValue('Edited Instruction');
});

test('shows local validation details without a generic create save alert', async ({ page }) => {
  let saveRequests = 0;
  await page.route('**/api/instructions', (route) => {
    if (route.request().method() === 'POST') {
      saveRequests++;
      return route.fulfill({ status: 500 });
    }

    return route.fulfill({ json: [] });
  });

  await page.goto('/instruction/new', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Add duration' }).click();
  await expect(page.getByRole('button', { name: 'Add duration' })).toBeHidden();
  await page.getByLabel('Duration', { exact: true }).fill('invalid');
  await expect(page.getByLabel('Duration', { exact: true })).toHaveValue('invalid');
  await page.getByRole('button', { name: 'Save' }).click();

  expect(saveRequests).toBe(0);
  await expect(page.getByRole('alert')).toHaveCount(1);
  await expect(page.getByRole('alert')).not.toContainText('Failed to save instruction.');
});

test('shows a specific message when the server rejects a create as invalid YAML', async ({ page }) => {
  let saveRequests = 0;
  await page.route('**/api/instructions', (route) => {
    if (route.request().method() === 'POST') {
      saveRequests++;
      return route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          statusCode: 400,
          statusMessage: 'Instruction YAML is not valid',
          data: { code: 'invalid_yaml' },
        }),
      });
    }

    return route.fulfill({ json: [] });
  });

  await page.goto('/instruction/new', { waitUntil: 'networkidle' });
  await page.getByLabel('Name').fill('New Instruction');
  await page.getByLabel('Text').fill('A step to keep');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('alert').last()).toHaveText('Instruction YAML is not valid.');
  await expect(page).toHaveURL(/\/instruction\/new$/);
  await expect(page.getByLabel('Name')).toHaveValue('New Instruction');
  expect(saveRequests).toBe(1);
});

test('shows a specific message when the server rejects an edit as invalid YAML', async ({ page }) => {
  await page.route('**/api/instructions', route => route.fulfill({ json: [] }));
  await page.route('**/api/instructions/known', (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({
        json: {
          id: 'known',
          instruction: {
            name: 'Existing Instruction',
            steps: [
              { id: 'step-1', text: 'Keep this step' },
            ],
          },
          yaml: `name: Existing Instruction
steps:
  - id: step-1
    text: Keep this step
`,
        },
      });
    }

    return route.fulfill({
      status: 400,
      contentType: 'application/json',
      body: JSON.stringify({
        statusCode: 400,
        statusMessage: 'Instruction YAML is not valid',
        data: { code: 'invalid_yaml' },
      }),
    });
  });

  await page.goto('/instruction/known/edit');
  await page.getByLabel('Name').fill('Edited Instruction');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('alert').last()).toHaveText('Instruction YAML is not valid.');
  await expect(page).toHaveURL(/\/instruction\/known\/edit$/);
  await expect(page.getByLabel('Name')).toHaveValue('Edited Instruction');
});

test('shows general save feedback for a non-YAML bad request', async ({ page }) => {
  await page.route('**/api/instructions', route => route.fulfill({ json: [] }));
  await page.route('**/api/instructions/known', (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({
        json: {
          id: 'known',
          instruction: {
            name: 'Existing Instruction',
            steps: [
              { id: 'step-1', text: 'Keep this step' },
            ],
          },
          yaml: `name: Existing Instruction
steps:
  - id: step-1
    text: Keep this step
`,
        },
      });
    }

    return route.fulfill({
      status: 400,
      contentType: 'application/json',
      body: JSON.stringify({
        statusCode: 400,
        statusMessage: 'One or more media assets are unavailable or not staged for this draft',
        data: { code: 'media_invalid' },
      }),
    });
  });

  await page.goto('/instruction/known/edit');
  await page.getByLabel('Name').fill('Edited Instruction');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('alert').last()).toHaveText('Failed to save instruction. Please try again.');
});

test('clears an edit save alert when retrying and shows it again if retry fails', async ({ page }) => {
  let saveAttempts = 0;
  let signalSecondAttempt!: () => void;
  let releaseSecondAttempt!: () => void;
  const secondAttemptStarted = new Promise<void>((resolve) => {
    signalSecondAttempt = resolve;
  });
  const secondAttemptResponse = new Promise<void>((resolve) => {
    releaseSecondAttempt = resolve;
  });

  await page.route('**/api/instructions', route => route.fulfill({ json: [] }));
  await page.route('**/api/instructions/known', async (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({
        json: {
          id: 'known',
          instruction: {
            name: 'Existing Instruction',
            steps: [
              { id: 'step-1', text: 'Keep this step' },
            ],
          },
          yaml: `name: Existing Instruction
steps:
  - id: step-1
    text: Keep this step
`,
        },
      });
    }

    saveAttempts++;
    if (saveAttempts === 2) {
      signalSecondAttempt();
      await secondAttemptResponse;
    }
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
  });

  await page.goto('/instruction/known/edit');
  await page.getByLabel('Name').fill('Edited Instruction');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert').last()).toHaveText('Failed to save instruction. Please try again.');

  await page.getByRole('button', { name: 'Save' }).click();
  await secondAttemptStarted;
  try {
    await expect(page.getByRole('alert')).toHaveCount(0);
  } finally {
    releaseSecondAttempt();
  }

  await expect(page.getByRole('alert').last()).toHaveText('Failed to save instruction. Please try again.');
  await expect(page.getByLabel('Name')).toHaveValue('Edited Instruction');
});
