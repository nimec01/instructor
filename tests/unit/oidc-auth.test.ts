/// <reference types="node" />

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Events, OAuth2Server } from 'oauth2-mock-server';
import { afterEach, describe, expect, it } from 'vitest';
import { createReadyDatabase } from '../../server/db/client';
import { createAuthHandler } from '../../server/utils/auth';

const databases: Array<{
  close: () => void;
  directory: string;
}> = [];
const providers: OAuth2Server[] = [];

interface ProviderProfile {
  email: string;
  emailVerified?: boolean;
  name: string;
  subject: string;
}

interface ControlledOidcProvider {
  discoveryUrl: string;
  setProfile: (profile: ProviderProfile) => void;
}

interface TestAuthOptions {
  emailVerificationPolicy?: 'provider' | 'application' | 'none';
  emailVerificationRequired?: boolean;
  selfRegistrationEnabled?: boolean;
  usernamePasswordEnabled?: boolean;
  verificationEmailSender?: (email: string, url: string) => Promise<void>;
}

afterEach(async () => {
  for (const provider of providers.splice(0)) {
    await provider.stop();
  }

  for (const database of databases.splice(0)) {
    database.close();
    await rm(database.directory, { recursive: true, force: true });
  }
});

async function createTestAuth(discoveryUrl: string, options: TestAuthOptions = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'instructor-oidc-auth-'));
  const ready = await createReadyDatabase({
    dsn: `file:${join(directory, 'auth.db')}`,
  });
  databases.push({
    close: ready.close,
    directory,
  });

  return createAuthHandler(ready.database, {
    enabled: true,
    usernamePasswordEnabled: options.usernamePasswordEnabled ?? false,
    selfRegistrationEnabled: options.selfRegistrationEnabled ?? false,
    bootstrapToken: 'private-bootstrap-token',
    oidcProviders: [
      {
        providerId: 'test-oidc',
        name: 'Test Identity',
        clientId: 'test-client-id',
        clientSecret: 'test-client-secret',
        discoveryUrl,
        emailVerificationPolicy: options.emailVerificationPolicy ?? 'provider',
      },
    ],
    emailVerificationRequired: options.emailVerificationRequired,
    verificationEmailSender: options.verificationEmailSender,
    baseURL: 'http://localhost/api/auth',
    secret: 'test-secret-with-at-least-thirty-two-characters',
  });
}

async function createControlledOidcProvider(): Promise<ControlledOidcProvider> {
  const server = new OAuth2Server();
  let profile: ProviderProfile = {
    email: 'oidc-user@example.test',
    emailVerified: true,
    name: 'Provider Name',
    subject: 'provider-subject',
  };
  await server.issuer.keys.generate('RS256');
  server.service.on(Events.BeforeTokenSigning, (token) => {
    Object.assign(token.payload, {
      aud: 'test-client-id',
      email: profile.email,
      email_verified: profile.emailVerified,
      name: profile.name,
      sub: profile.subject,
    });
  });
  server.service.on(Events.BeforeUserinfo, (response) => {
    response.body = {
      email: profile.email,
      email_verified: profile.emailVerified,
      name: profile.name,
      sub: profile.subject,
    };
  });
  await server.start(0, '127.0.0.1');
  providers.push(server);
  const issuerUrl = server.issuer.url;
  if (!issuerUrl)
    throw new Error('The controlled OIDC provider did not expose its issuer URL.');

  return {
    discoveryUrl: new URL('/.well-known/openid-configuration', issuerUrl).toString(),
    setProfile: (newProfile) => {
      profile = newProfile;
    },
  };
}

async function completeOidcSignIn(
  handler: (request: Request) => Promise<Response>,
  providerId: string,
  registration: {
    bootstrapToken?: string;
    username: string;
    displayName: string;
  } = {
    username: 'existing_user',
    displayName: 'Existing User',
  },
  requestSignUp = true,
): Promise<Response> {
  const signInResponse = await handler(authRequest('/sign-in/social', {
    provider: providerId,
    ...(requestSignUp && { requestSignUp }),
    callbackURL: 'http://localhost/oidc-complete',
    newUserCallbackURL: 'http://localhost/oidc-complete',
    ...registration,
  }));
  const signInBody = await signInResponse.json() as { url?: string };
  if (!signInBody.url)
    throw new Error('OIDC sign-in did not return an authorization URL.');
  expect(signInBody.url).not.toContain('test-client-secret');

  const authorizeResponse = await fetch(signInBody.url, { redirect: 'manual' });
  const callbackUrl = authorizeResponse.headers.get('location');
  if (!callbackUrl)
    throw new Error('The controlled OIDC provider did not return a callback URL.');

  const stateCookies = signInResponse.headers.getSetCookie()
    .map(cookie => cookie.split(';')[0])
    .join('; ');
  return handler(new Request(callbackUrl, {
    headers: {
      cookie: stateCookies,
    },
  }));
}

function authRequest(path: string, body: Record<string, unknown>): Request {
  return new Request(`http://localhost/api/auth${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

describe('oIDC account authentication', () => {
  it('requires the private bootstrap token before starting the first OIDC registration', async () => {
    const provider = await createControlledOidcProvider();
    const handler = await createTestAuth(provider.discoveryUrl);

    const response = await handler(authRequest('/sign-in/social', {
      provider: 'test-oidc',
      requestSignUp: true,
      callbackURL: 'http://localhost/',
      bootstrapToken: 'incorrect-token',
      additionalData: {
        username: 'first_user',
        displayName: 'First User',
      },
    }));

    expect(response.status).toBe(403);
  });

  it('creates the first OIDC User with the chosen username and verified provider email', async () => {
    const provider = await createControlledOidcProvider();
    const handler = await createTestAuth(provider.discoveryUrl);

    const callbackResponse = await completeOidcSignIn(handler, 'test-oidc', {
      bootstrapToken: 'private-bootstrap-token',
      username: 'first_oidc_user',
      displayName: 'First OIDC User',
    });

    expect(callbackResponse.status).toBe(302);
    const sessionCookie = callbackResponse.headers.getSetCookie()
      .find(cookie => cookie.startsWith('better-auth.session_token='));
    expect(sessionCookie).toBeDefined();
    if (!sessionCookie)
      throw new Error('The OIDC callback did not issue a session cookie.');

    const sessionResponse = await handler(new Request('http://localhost/api/auth/get-session', {
      headers: {
        cookie: sessionCookie.split(';')[0] ?? sessionCookie,
      },
    }));

    expect(await sessionResponse.json()).toMatchObject({
      user: {
        username: 'first_oidc_user',
        name: 'First OIDC User',
        email: 'oidc-user@example.test',
        emailVerified: true,
        role: 'admin',
      },
    });
  });

  it('keeps OIDC self-registration closed after bootstrap unless the host enables it', async () => {
    const provider = await createControlledOidcProvider();
    const handler = await createTestAuth(provider.discoveryUrl);
    await completeOidcSignIn(handler, 'test-oidc', {
      bootstrapToken: 'private-bootstrap-token',
      username: 'first_oidc_user',
      displayName: 'First OIDC User',
    });

    const rejectedRegistration = await handler(authRequest('/sign-in/social', {
      provider: 'test-oidc',
      requestSignUp: true,
      callbackURL: 'http://localhost/oidc-complete',
      username: 'second_oidc_user',
      displayName: 'Second OIDC User',
    }));

    expect(rejectedRegistration.status).toBe(403);

    const existingSignIn = await completeOidcSignIn(handler, 'test-oidc', undefined, false);
    expect(existingSignIn.headers.getSetCookie().some(
      cookie => cookie.startsWith('better-auth.session_token='),
    )).toBe(true);
  });

  it('allows later OIDC registration only under host policy and enforces unique usernames', async () => {
    const provider = await createControlledOidcProvider();
    const handler = await createTestAuth(provider.discoveryUrl, {
      selfRegistrationEnabled: true,
    });
    await completeOidcSignIn(handler, 'test-oidc', {
      bootstrapToken: 'private-bootstrap-token',
      username: 'first_oidc_user',
      displayName: 'First OIDC User',
    });
    provider.setProfile({
      email: 'second@example.test',
      emailVerified: true,
      name: 'Second User',
      subject: 'second-subject',
    });

    const duplicateUsername = await completeOidcSignIn(handler, 'test-oidc', {
      username: 'first_oidc_user',
      displayName: 'Second User',
    });
    expect(duplicateUsername.headers.getSetCookie().some(
      cookie => cookie.startsWith('better-auth.session_token='),
    )).toBe(false);

    const acceptedRegistration = await completeOidcSignIn(handler, 'test-oidc', {
      username: 'second_oidc_user',
      displayName: 'Second User',
    });
    const sessionCookie = acceptedRegistration.headers.getSetCookie()
      .find(cookie => cookie.startsWith('better-auth.session_token='));
    expect(sessionCookie).toBeDefined();
    if (!sessionCookie)
      throw new Error('The second OIDC callback did not issue a session cookie.');

    const sessionResponse = await handler(new Request('http://localhost/api/auth/get-session', {
      headers: {
        cookie: sessionCookie.split(';')[0] ?? sessionCookie,
      },
    }));
    expect(await sessionResponse.json()).toMatchObject({
      user: {
        username: 'second_oidc_user',
        role: 'user',
      },
    });
  });

  it('does not create an OIDC User when the provider email is unverified', async () => {
    const provider = await createControlledOidcProvider();
    const handler = await createTestAuth(provider.discoveryUrl);
    provider.setProfile({
      email: 'unverified@example.test',
      emailVerified: false,
      name: 'Unverified User',
      subject: 'unverified-subject',
    });

    const rejectedCallback = await completeOidcSignIn(handler, 'test-oidc', {
      bootstrapToken: 'private-bootstrap-token',
      username: 'unverified_user',
      displayName: 'Unverified User',
    });
    expect(rejectedCallback.headers.getSetCookie().some(
      cookie => cookie.startsWith('better-auth.session_token='),
    )).toBe(false);

    provider.setProfile({
      email: 'unverified@example.test',
      emailVerified: true,
      name: 'Unverified User',
      subject: 'unverified-subject',
    });
    const acceptedCallback = await completeOidcSignIn(handler, 'test-oidc', {
      bootstrapToken: 'private-bootstrap-token',
      username: 'verified_user',
      displayName: 'Verified User',
    });

    expect(acceptedCallback.headers.getSetCookie().some(
      cookie => cookie.startsWith('better-auth.session_token='),
    )).toBe(true);
  });

  it('uses application email verification when the host selects that policy', async () => {
    const provider = await createControlledOidcProvider();
    provider.setProfile({
      email: 'application-verified@example.test',
      emailVerified: false,
      name: 'Application Verified User',
      subject: 'application-verified-subject',
    });
    let verificationUrl: string | undefined;
    const handler = await createTestAuth(provider.discoveryUrl, {
      emailVerificationPolicy: 'application',
      emailVerificationRequired: true,
      verificationEmailSender: async (_email, url) => {
        verificationUrl = url;
      },
    });

    const initialCallback = await completeOidcSignIn(handler, 'test-oidc', {
      bootstrapToken: 'private-bootstrap-token',
      username: 'application_user',
      displayName: 'Application Verified User',
    });
    expect(initialCallback.headers.getSetCookie().some(
      cookie => cookie.startsWith('better-auth.session_token='),
    )).toBe(false);
    expect(verificationUrl).toBeDefined();
    if (!verificationUrl)
      throw new Error('The application verification email was not sent.');

    const verificationResponse = await handler(new Request(verificationUrl));
    expect(verificationResponse.status).toBeGreaterThanOrEqual(300);
    expect(verificationResponse.status).toBeLessThan(400);

    const signedInCallback = await completeOidcSignIn(handler, 'test-oidc', undefined, false);
    expect(signedInCallback.headers.getSetCookie().some(
      cookie => cookie.startsWith('better-auth.session_token='),
    )).toBe(true);
  });

  it('distinguishes successful and failed application verification email delivery', async () => {
    const provider = await createControlledOidcProvider();
    provider.setProfile({
      email: 'verification-delivery@example.test',
      emailVerified: false,
      name: 'Verification Delivery User',
      subject: 'verification-delivery-subject',
    });
    const successfulHandler = await createTestAuth(provider.discoveryUrl, {
      emailVerificationPolicy: 'application',
      emailVerificationRequired: true,
      verificationEmailSender: async () => {},
    });
    const successfulCallback = await completeOidcSignIn(successfulHandler, 'test-oidc', {
      bootstrapToken: 'private-bootstrap-token',
      username: 'delivery_success',
      displayName: 'Delivery Success',
    });
    const successfulLocation = new URL(successfulCallback.headers.get('location') ?? 'http://localhost/');
    expect(successfulLocation.searchParams.get('verification')).toBe('sent');
    expect(successfulCallback.headers.getSetCookie().some(
      cookie => cookie.startsWith('better-auth.session_token='),
    )).toBe(false);

    const failedHandler = await createTestAuth(provider.discoveryUrl, {
      emailVerificationPolicy: 'application',
      emailVerificationRequired: true,
      verificationEmailSender: async () => {
        throw new Error('SMTP unavailable');
      },
    });
    const failedCallback = await completeOidcSignIn(failedHandler, 'test-oidc', {
      bootstrapToken: 'private-bootstrap-token',
      username: 'delivery_failure',
      displayName: 'Delivery Failure',
    });
    const failedLocation = new URL(failedCallback.headers.get('location') ?? 'http://localhost/');
    expect(failedLocation.searchParams.get('verification')).toBe('failed');
    expect(failedCallback.headers.getSetCookie().some(
      cookie => cookie.startsWith('better-auth.session_token='),
    )).toBe(false);
  });

  it('redirects SSO application verification to the confirmation page', async () => {
    const provider = await createControlledOidcProvider();
    provider.setProfile({
      email: 'application-confirmation@example.test',
      emailVerified: false,
      name: 'Application Confirmation User',
      subject: 'application-confirmation-subject',
    });
    let verificationUrl: string | undefined;
    const handler = await createTestAuth(provider.discoveryUrl, {
      emailVerificationPolicy: 'application',
      emailVerificationRequired: true,
      verificationEmailSender: async (_email, url) => {
        verificationUrl = url;
      },
    });

    const signInResponse = await handler(authRequest('/sign-in/social', {
      provider: 'test-oidc',
      requestSignUp: true,
      callbackURL: 'http://localhost/de/',
      newUserCallbackURL: 'http://localhost/de/',
      bootstrapToken: 'private-bootstrap-token',
      username: 'applicationconfirmation',
      displayName: 'Application Confirmation User',
    }));
    const signInBody = await signInResponse.json() as { url?: string };
    if (!signInBody.url)
      throw new Error('OIDC sign-in did not return an authorization URL.');

    const authorizeResponse = await fetch(signInBody.url, { redirect: 'manual' });
    const callbackUrl = authorizeResponse.headers.get('location');
    if (!callbackUrl)
      throw new Error('The controlled OIDC provider did not return a callback URL.');

    const stateCookies = signInResponse.headers.getSetCookie()
      .map(cookie => cookie.split(';')[0])
      .join('; ');
    await handler(new Request(callbackUrl, {
      headers: {
        cookie: stateCookies,
      },
    }));

    expect(verificationUrl).toBeDefined();
    if (!verificationUrl)
      throw new Error('The application verification email was not sent.');

    const verificationResponse = await handler(new Request(verificationUrl));

    expect(verificationResponse.status).toBe(302);
    expect(verificationResponse.headers.get('location')).toBe('http://localhost/de/verify-email?verified=1');
  });

  it.each([false, undefined])('allows OIDC sign-in without email verification when email_verified is %s', async (emailVerified) => {
    const provider = await createControlledOidcProvider();
    provider.setProfile({
      email: 'unverified@example.test',
      emailVerified,
      name: 'Unverified User',
      subject: 'unverified-subject',
    });
    const verificationEmails: string[] = [];
    const handler = await createTestAuth(provider.discoveryUrl, {
      emailVerificationPolicy: 'none',
      emailVerificationRequired: true,
      verificationEmailSender: async (email) => {
        verificationEmails.push(email);
      },
    });

    const callback = await completeOidcSignIn(handler, 'test-oidc', {
      bootstrapToken: 'private-bootstrap-token',
      username: 'unverified_user',
      displayName: 'Unverified User',
    });
    const sessionCookie = callback.headers.getSetCookie()
      .find(cookie => cookie.startsWith('better-auth.session_token='));
    expect(sessionCookie).toBeDefined();
    expect(verificationEmails).toEqual([]);
    if (!sessionCookie)
      throw new Error('The OIDC callback did not issue a session cookie.');

    const sessionResponse = await handler(new Request('http://localhost/api/auth/get-session', {
      headers: {
        cookie: sessionCookie.split(';')[0] ?? sessionCookie,
      },
    }));
    expect(await sessionResponse.json()).toMatchObject({
      user: {
        email: 'unverified@example.test',
        emailVerified: false,
      },
    });
  });

  it('does not merge by email and requires an authenticated request to link an OIDC identity', async () => {
    const provider = await createControlledOidcProvider();
    let verificationUrl: string | undefined;
    const handler = await createTestAuth(provider.discoveryUrl, {
      usernamePasswordEnabled: true,
      emailVerificationRequired: true,
      verificationEmailSender: async (_email, url) => {
        verificationUrl = url;
      },
    });
    const password = 'a-safe-test-password';
    const signupResponse = await handler(authRequest('/sign-up/email', {
      email: 'oidc-user@example.test',
      name: 'Password User',
      password,
      username: 'password_user',
      bootstrapToken: 'private-bootstrap-token',
    }));
    expect(signupResponse.status).toBe(200);
    if (!verificationUrl)
      throw new Error('The password account verification email was not sent.');
    await handler(new Request(verificationUrl));

    const passwordSignIn = await handler(authRequest('/sign-in/username', {
      username: 'password_user',
      password,
    }));
    const sessionCookie = passwordSignIn.headers.getSetCookie()
      .find(cookie => cookie.startsWith('better-auth.session_token='));
    expect(sessionCookie).toBeDefined();
    if (!sessionCookie)
      throw new Error('The password sign-in did not issue a session cookie.');
    const sessionCookieValue = sessionCookie.split(';')[0] ?? sessionCookie;

    const unlinkedCallback = await completeOidcSignIn(handler, 'test-oidc', undefined, false);
    expect(unlinkedCallback.headers.getSetCookie().some(
      cookie => cookie.startsWith('better-auth.session_token='),
    )).toBe(false);

    const unauthenticatedLink = await handler(authRequest('/link-social', {
      provider: 'test-oidc',
      callbackURL: 'http://localhost/linked',
    }));
    expect(unauthenticatedLink.status).toBe(401);

    const linkResponse = await handler(new Request('http://localhost/api/auth/link-social', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'cookie': sessionCookieValue,
      },
      body: JSON.stringify({
        provider: 'test-oidc',
        callbackURL: 'http://localhost/linked',
      }),
    }));
    expect(linkResponse.status).toBe(200);
    const linkBody = await linkResponse.json() as { url?: string };
    if (!linkBody.url)
      throw new Error('The authenticated link request did not return an authorization URL.');

    const authorizeResponse = await fetch(linkBody.url, { redirect: 'manual' });
    const linkCallbackUrl = authorizeResponse.headers.get('location');
    if (!linkCallbackUrl)
      throw new Error('The controlled OIDC provider did not return a link callback URL.');
    const linkCookies = [
      ...linkResponse.headers.getSetCookie().map(cookie => cookie.split(';')[0]),
      sessionCookieValue,
    ].join('; ');
    const linkedCallback = await handler(new Request(linkCallbackUrl, {
      headers: {
        cookie: linkCookies,
      },
    }));
    expect(linkedCallback.status).toBe(302);

    const signedInCallback = await completeOidcSignIn(handler, 'test-oidc', undefined, false);
    expect(signedInCallback.headers.getSetCookie().some(
      cookie => cookie.startsWith('better-auth.session_token='),
    )).toBe(true);
  });
});
