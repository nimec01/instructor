import { expect, test } from '@playwright/test';

async function registerUser(
  context: import('@playwright/test').BrowserContext,
  username: string,
  bootstrap: boolean = false,
) {
  const response = await context.request.post('/api/auth/sign-up/email', {
    data: {
      ...(bootstrap && { bootstrapToken: 'e2e-bootstrap-token' }),
      email: `${username}@example.test`,
      name: username,
      password: 'a-safe-e2e-password',
      username,
    },
  });
  expect(response.status(), await response.text()).toBe(200);
}

test('shows account actions for signed-out, regular, and administrator visitors', async ({ browser }) => {
  test.skip(process.env.NUXT_AUTH_SELF_REGISTRATION_ENABLED !== 'true');

  const suffix = Date.now();
  const signedOutContext = await browser.newContext();
  const adminContext = await browser.newContext();
  const userContext = await browser.newContext();

  try {
    const signedOutPage = await signedOutContext.newPage();
    await signedOutPage.goto('/de/instructions', { waitUntil: 'networkidle' });

    const signedOutToggle = signedOutPage.getByRole('button', { name: 'Kontomenü' });
    await expect(signedOutToggle).toBeVisible();
    await expect(signedOutToggle.locator('svg')).toBeVisible();
    await signedOutToggle.focus();
    await signedOutPage.keyboard.press('Enter');

    const signedOutMenu = signedOutPage.getByRole('navigation', { name: 'Kontomenü' });
    await expect(signedOutToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(signedOutMenu.getByRole('link', { name: 'Anmelden' })).toHaveAttribute('href', '/de/login');
    await expect(signedOutMenu.getByRole('link', { name: 'Konto erstellen' })).toHaveAttribute('href', '/de/register');
    await expect(signedOutMenu.getByRole('link', { name: 'Kontoeinstellungen' })).toHaveCount(0);
    await expect(signedOutMenu.getByRole('link', { name: 'Administrator-Einstellungen' })).toHaveCount(0);

    await signedOutPage.keyboard.press('Escape');
    await expect(signedOutMenu).toBeHidden();
    await expect(signedOutToggle).toBeFocused();
    await signedOutToggle.click();
    await signedOutPage.mouse.click(20, 200);
    await expect(signedOutMenu).toBeHidden();

    await signedOutPage.goto('/de/account', { waitUntil: 'networkidle' });
    const signInUrl = new URL(signedOutPage.url());
    expect(signInUrl.pathname).toBe('/de/login');
    expect(signInUrl.searchParams.get('redirectTo')).toBe('/de/account');
    await signedOutPage.goto('/de/instructions?redirectTo=%2Fde%2Faccount', { waitUntil: 'networkidle' });
    await signedOutPage.getByRole('button', { name: 'Kontomenü' }).click();
    const redirectedAccountMenu = signedOutPage.getByRole('navigation', { name: 'Kontomenü' });
    const signInHref = await redirectedAccountMenu.getByRole('link', { name: 'Anmelden' }).getAttribute('href');
    expect(signInHref).not.toBeNull();
    expect(new URL(signInHref ?? '', signedOutPage.url()).searchParams.get('redirectTo')).toBe('/de/account');
    const registerHref = await redirectedAccountMenu.getByRole('link', { name: 'Konto erstellen' }).getAttribute('href');
    expect(registerHref).not.toBeNull();
    expect(new URL(registerHref ?? '', signedOutPage.url()).searchParams.get('redirectTo')).toBe('/de/account');

    await registerUser(adminContext, `menuadmin_${suffix}`, true);
    const adminPage = await adminContext.newPage();
    await adminPage.goto('/de/instructions', { waitUntil: 'networkidle' });

    const adminToggle = adminPage.getByRole('button', { name: 'Kontomenü' });
    await expect(adminToggle).toContainText('ME');
    await adminToggle.click();
    const adminMenu = adminPage.getByRole('navigation', { name: 'Kontomenü' });
    await expect(adminMenu.getByRole('link', { name: 'Kontoeinstellungen' })).toHaveAttribute('href', '/de/account');
    await expect(adminMenu.getByRole('link', { name: 'Administrator-Einstellungen' })).toHaveAttribute('href', '/de/admin');
    await expect(adminMenu.getByRole('button', { name: 'Abmelden' })).toBeVisible();
    await adminMenu.getByRole('link', { name: 'Kontoeinstellungen' }).click();
    await expect(adminPage).toHaveURL('/de/account');

    await registerUser(userContext, `menuuser_${suffix}`);
    const userPage = await userContext.newPage();
    await userPage.goto('/de/instructions', { waitUntil: 'networkidle' });

    const userToggle = userPage.getByRole('button', { name: 'Kontomenü' });
    await expect(userToggle).toContainText('ME');
    await userToggle.click();
    const userMenu = userPage.getByRole('navigation', { name: 'Kontomenü' });
    await expect(userMenu.getByRole('link', { name: 'Kontoeinstellungen' })).toHaveAttribute('href', '/de/account');
    await expect(userMenu.getByRole('link', { name: 'Administrator-Einstellungen' })).toHaveCount(0);
    await expect(userMenu.getByRole('button', { name: 'Abmelden' })).toBeVisible();
    await userMenu.getByRole('button', { name: 'Abmelden' }).click();
    await expect(userPage).toHaveURL(/\/de\/login$/);
    await expect(userMenu).toBeHidden();
  } finally {
    await signedOutContext.close();
    await adminContext.close();
    await userContext.close();
  }
});

test('omits account creation when registration is unavailable', async ({ browser }) => {
  test.skip(process.env.NUXT_AUTH_SELF_REGISTRATION_ENABLED !== 'false');

  const suffix = Date.now();
  const adminContext = await browser.newContext();
  const signedOutContext = await browser.newContext();

  try {
    await registerUser(adminContext, `menuadmin_${suffix}`, true);
    const signedOutPage = await signedOutContext.newPage();
    await signedOutPage.goto('/instructions', { waitUntil: 'networkidle' });
    await signedOutPage.getByRole('button', { name: 'Account menu' }).click();

    const menu = signedOutPage.getByRole('navigation', { name: 'Account menu' });
    await expect(menu.getByRole('link', { name: 'Sign in' })).toBeVisible();
    await expect(menu.getByRole('link', { name: 'Create account' })).toHaveCount(0);
    await expect(menu.getByRole('link', { name: 'Account settings' })).toHaveCount(0);
    await expect(menu.getByRole('link', { name: 'Administrator settings' })).toHaveCount(0);
  } finally {
    await adminContext.close();
    await signedOutContext.close();
  }
});
