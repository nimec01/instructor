/// <reference types="node" />

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createReadyDatabase } from '../../server/db/client';
import { createAuthHandler } from '../../server/utils/auth';

const databases: Array<{
  close: () => void;
  directory: string;
}> = [];

afterEach(async () => {
  for (const database of databases.splice(0)) {
    database.close();
    await rm(database.directory, { recursive: true, force: true });
  }
});

async function createTestAuth(config: {
  enabled: boolean;
  usernamePasswordEnabled: boolean;
  selfRegistrationEnabled: boolean;
  bootstrapToken?: string;
  emailVerificationRequired?: boolean;
  verificationEmailSender?: (email: string, url: string) => Promise<void>;
}) {
  const directory = await mkdtemp(join(tmpdir(), 'instructor-auth-'));
  const ready = await createReadyDatabase({
    dsn: `file:${join(directory, 'auth.db')}`,
  });
  databases.push({
    close: ready.close,
    directory,
  });

  return createAuthHandler(ready.database, {
    ...config,
    baseURL: 'http://localhost/api/auth',
    secret: 'test-secret-with-at-least-thirty-two-characters',
  });
}

function authRequest(path: string, body?: Record<string, unknown>, cookie?: string): Request {
  return new Request(`http://localhost/api/auth${path}`, {
    method: body
      ? 'POST'
      : 'GET',
    headers: {
      ...(body && { 'content-type': 'application/json' }),
      ...(cookie && { cookie }),
    },
    ...(body && {
      body: JSON.stringify(body),
    }),
  });
}

describe('account authentication', () => {
  it('keeps auth endpoints unavailable when account mode is disabled', async () => {
    const handler = await createTestAuth({
      enabled: false,
      usernamePasswordEnabled: false,
      selfRegistrationEnabled: false,
    });

    const response = await handler(authRequest('/get-session'));

    expect(response.status).toBe(404);
  });

  it('registers the bootstrap user as the only instance administrator and supports username sessions', async () => {
    const handler = await createTestAuth({
      enabled: true,
      usernamePasswordEnabled: true,
      selfRegistrationEnabled: false,
      bootstrapToken: 'private-bootstrap-token',
    });

    const signupResponse = await handler(authRequest('/sign-up/email', {
      email: 'admin@example.test',
      name: 'Instance Admin',
      password: 'a-safe-test-password',
      username: 'admin',
      bootstrapToken: 'private-bootstrap-token',
    }));

    expect(signupResponse.status).toBe(200);
    const signupCookie = signupResponse.headers.get('set-cookie');
    expect(signupCookie).toContain('better-auth.session_token');

    const signupSession = await handler(authRequest('/get-session', undefined, signupCookie ?? undefined));
    const signupSessionBody = await signupSession.json() as {
      user: { username: string; name: string; role: string };
    };
    expect(signupSessionBody.user).toMatchObject({
      username: 'admin',
      name: 'Instance Admin',
      role: 'admin',
    });

    const rejectedSignup = await handler(authRequest('/sign-up/email', {
      email: 'second@example.test',
      name: 'Second User',
      password: 'a-safe-test-password',
      username: 'second',
    }));
    expect(rejectedSignup.status).toBe(403);

    const signOutResponse = await handler(authRequest('/sign-out', {}, signupCookie ?? undefined));
    expect(signOutResponse.status).toBe(200);

    const signInResponse = await handler(authRequest('/sign-in/username', {
      username: 'admin',
      password: 'a-safe-test-password',
    }));
    expect(signInResponse.status).toBe(200);
    const signInCookie = signInResponse.headers.get('set-cookie');
    expect(signInCookie).toContain('better-auth.session_token');

    const signedInSession = await handler(authRequest('/get-session', undefined, signInCookie ?? undefined));
    expect(signedInSession.status).toBe(200);
    expect(await signedInSession.json()).toMatchObject({
      user: {
        username: 'admin',
        role: 'admin',
      },
    });
  });

  it('assigns instance-administrator status to only one concurrent first registration', async () => {
    const handler = await createTestAuth({
      enabled: true,
      usernamePasswordEnabled: true,
      selfRegistrationEnabled: false,
      bootstrapToken: 'private-bootstrap-token',
    });
    const register = (username: string) => handler(authRequest('/sign-up/email', {
      email: `${username}@example.test`,
      name: username,
      password: 'a-safe-test-password',
      username,
      bootstrapToken: 'private-bootstrap-token',
    }));

    const responses = await Promise.all([
      register('first'),
      register('second'),
    ]);

    expect(responses.map(response => response.status).sort()).toEqual([200, 403]);
    const adminSessions = await Promise.all(responses.map(async (response) => {
      const cookie = response.headers.get('set-cookie');
      if (response.status !== 200 || !cookie)
        return false;
      const session = await handler(authRequest('/get-session', undefined, cookie));
      const body = await session.json() as { user?: { role?: string } } | null;
      return body?.user?.role === 'admin';
    }));

    expect(adminSessions.filter(Boolean)).toHaveLength(1);
  });

  it('rejects a username already used by another account', async () => {
    const handler = await createTestAuth({
      enabled: true,
      usernamePasswordEnabled: true,
      selfRegistrationEnabled: true,
      bootstrapToken: 'private-bootstrap-token',
    });

    const firstSignup = await handler(authRequest('/sign-up/email', {
      email: 'first@example.test',
      name: 'First User',
      password: 'a-safe-test-password',
      username: 'taken_name',
      bootstrapToken: 'private-bootstrap-token',
    }));
    expect(firstSignup.status, await firstSignup.clone().text()).toBe(200);

    const duplicateSignup = await handler(authRequest('/sign-up/email', {
      email: 'second@example.test',
      name: 'Second User',
      password: 'a-safe-test-password',
      username: 'taken_name',
    }));

    expect(duplicateSignup.status).toBeGreaterThanOrEqual(400);
    expect(duplicateSignup.status).toBeLessThan(500);
  });

  it('requires verified email before sign-in when the host enables verification', async () => {
    let verificationURL: string | undefined;
    const handler = await createTestAuth({
      enabled: true,
      usernamePasswordEnabled: true,
      selfRegistrationEnabled: false,
      bootstrapToken: 'private-bootstrap-token',
      emailVerificationRequired: true,
      verificationEmailSender: async (_email, url) => {
        verificationURL = url;
      },
    });

    const signupResponse = await handler(authRequest('/sign-up/email', {
      email: 'verify@example.test',
      name: 'Verify User',
      password: 'a-safe-test-password',
      username: 'verify',
      bootstrapToken: 'private-bootstrap-token',
    }));
    expect(signupResponse.status).toBe(200);
    expect(verificationURL).toBeDefined();

    const signInBeforeVerification = await handler(authRequest('/sign-in/username', {
      username: 'verify',
      password: 'a-safe-test-password',
    }));
    expect(signInBeforeVerification.status).toBe(403);

    const verifyResponse = await handler(new Request(verificationURL!));
    expect(verifyResponse.status).toBeGreaterThanOrEqual(300);
    expect(verifyResponse.status).toBeLessThan(400);

    const signInAfterVerification = await handler(authRequest('/sign-in/username', {
      username: 'verify',
      password: 'a-safe-test-password',
    }));
    expect(signInAfterVerification.status).toBe(200);
  });

  it('reports failed verification delivery without creating a usable session', async () => {
    let deliveryAttempts = 0;
    const handler = await createTestAuth({
      enabled: true,
      usernamePasswordEnabled: true,
      selfRegistrationEnabled: false,
      bootstrapToken: 'private-bootstrap-token',
      emailVerificationRequired: true,
      verificationEmailSender: async () => {
        deliveryAttempts += 1;
        throw new Error('SMTP authentication failed: private-mail-password');
      },
    });

    const signupResponse = await handler(authRequest('/sign-up/email', {
      email: 'delivery-failure@example.test',
      name: 'Delivery Failure',
      password: 'a-safe-test-password',
      username: 'deliveryfailure',
      bootstrapToken: 'private-bootstrap-token',
    }));

    expect(signupResponse.status).toBeGreaterThanOrEqual(400);
    expect(signupResponse.headers.get('set-cookie')).toBeNull();
    const signupBody = await signupResponse.json() as { message?: string };
    expect(signupBody.message).toBe('We could not send your verification email. Try signing in to request another email.');
    expect(signupBody.message).not.toContain('private-mail-password');
    expect(deliveryAttempts).toBe(1);

    const signInResponse = await handler(authRequest('/sign-in/username', {
      username: 'deliveryfailure',
      password: 'a-safe-test-password',
    }));

    expect(signInResponse.status).toBe(403);
    expect(signInResponse.headers.get('set-cookie')).toBeNull();
    expect(deliveryAttempts).toBe(2);
  });

  it('redirects successful email verification to its callback URL', async () => {
    let verificationURL: string | undefined;
    const handler = await createTestAuth({
      enabled: true,
      usernamePasswordEnabled: true,
      selfRegistrationEnabled: false,
      bootstrapToken: 'private-bootstrap-token',
      emailVerificationRequired: true,
      verificationEmailSender: async (_email, url) => {
        verificationURL = url;
      },
    });
    const callbackURL = 'http://localhost/de/verify-email?verified=1';

    await handler(authRequest('/sign-up/email', {
      email: 'verify-callback@example.test',
      name: 'Verify Callback',
      password: 'a-safe-test-password',
      username: 'verifycallback',
      bootstrapToken: 'private-bootstrap-token',
      callbackURL,
    }));

    expect(verificationURL).toBeDefined();
    const verificationLink = new URL(verificationURL!);
    expect(verificationLink.searchParams.get('callbackURL')).toBe(callbackURL);

    const verificationResponse = await handler(new Request(verificationURL!));

    expect(verificationResponse.status).toBe(302);
    expect(verificationResponse.headers.get('location')).toBe(callbackURL);
  });

  it('redirects invalid email verification links to the callback with an error', async () => {
    const handler = await createTestAuth({
      enabled: true,
      usernamePasswordEnabled: true,
      selfRegistrationEnabled: false,
      bootstrapToken: 'private-bootstrap-token',
      emailVerificationRequired: true,
      verificationEmailSender: async () => {},
    });
    const callbackURL = 'http://localhost/de/verify-email?verified=1';
    const verificationURL = new URL('http://localhost/api/auth/verify-email');
    verificationURL.searchParams.set('token', 'invalid-token');
    verificationURL.searchParams.set('callbackURL', callbackURL);

    const verificationResponse = await handler(new Request(verificationURL));

    expect(verificationResponse.status).toBe(302);
    const location = verificationResponse.headers.get('location');
    expect(location).toBeDefined();
    const redirectURL = new URL(location!, 'http://localhost');
    expect(redirectURL.origin + redirectURL.pathname).toBe('http://localhost/de/verify-email');
    expect(redirectURL.searchParams.get('verified')).toBe('1');
    expect(redirectURL.searchParams.get('error')).toBe('INVALID_TOKEN');
  });

  it('sends verification links with the default callback to the confirmation page', async () => {
    let verificationURL: string | undefined;
    const handler = await createTestAuth({
      enabled: true,
      usernamePasswordEnabled: true,
      selfRegistrationEnabled: false,
      bootstrapToken: 'private-bootstrap-token',
      emailVerificationRequired: true,
      verificationEmailSender: async (_email, url) => {
        verificationURL = url;
      },
    });

    await handler(authRequest('/sign-up/email', {
      email: 'legacy-callback@example.test',
      name: 'Legacy Callback',
      password: 'a-safe-test-password',
      username: 'legacycallback',
      bootstrapToken: 'private-bootstrap-token',
    }));

    expect(verificationURL).toBeDefined();
    expect(new URL(verificationURL!).searchParams.get('callbackURL')).toBe('/');

    const verificationResponse = await handler(new Request(verificationURL!));

    expect(verificationResponse.status).toBe(302);
    expect(verificationResponse.headers.get('location')).toBe('http://localhost/verify-email?verified=1');
  });

  it('routes invalid links with the default callback to error guidance', async () => {
    const handler = await createTestAuth({
      enabled: true,
      usernamePasswordEnabled: true,
      selfRegistrationEnabled: false,
      bootstrapToken: 'private-bootstrap-token',
      emailVerificationRequired: true,
      verificationEmailSender: async () => {},
    });
    const verificationURL = new URL('http://localhost/api/auth/verify-email');
    verificationURL.searchParams.set('token', 'invalid-token');
    verificationURL.searchParams.set('callbackURL', '/');

    const verificationResponse = await handler(new Request(verificationURL));

    expect(verificationResponse.status).toBe(302);
    const location = verificationResponse.headers.get('location');
    expect(location).toBeDefined();
    const redirectURL = new URL(location!, 'http://localhost');
    expect(redirectURL.pathname).toBe('/verify-email');
    expect(redirectURL.searchParams.get('verified')).toBe('1');
    expect(redirectURL.searchParams.get('error')).toBe('INVALID_TOKEN');
  });
});
