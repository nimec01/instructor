import type { BetterAuthPlugin } from 'better-auth';
import type { InstructionDatabase } from '../db/client';
import type { OIDCProviderConfiguration } from './oidc-config';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { addOAuthServerContext, APIError, createAuthMiddleware, getOAuthState } from 'better-auth/api';
import { admin, username } from 'better-auth/plugins';
import { genericOAuth } from 'better-auth/plugins/generic-oauth';
import { authAccountTable, authSessionTable, authSettingsTable, authUserTable, authVerificationTable } from '../db/schema';
import { hasRegisteredUsers } from './auth-state';

export interface AuthConfiguration {
  enabled: boolean;
  usernamePasswordEnabled: boolean;
  selfRegistrationEnabled: boolean;
  bootstrapToken?: string;
  emailVerificationRequired?: boolean;
  verificationEmailSender?: (email: string, url: string) => Promise<void>;
  oidcProviders?: OIDCProviderConfiguration[];
  baseURL: string;
  secret: string;
}

export interface AuthRequestHandler {
  (request: Request): Promise<Response>;
  getSession: (headers: Headers) => Promise<{ user: { id: string } } | null>;
}

const authHandlers = new WeakMap<InstructionDatabase, AuthRequestHandler>();
const verificationRequestIdHeader = 'x-instructor-verification-request-id';
const verificationDeliveryFailureMessage = 'We could not send your verification email. Try signing in to request another email.';

export function getAuthHandler(
  database: InstructionDatabase,
  configuration: AuthConfiguration,
): AuthRequestHandler {
  let handler = authHandlers.get(database);
  if (!handler) {
    handler = createAuthHandler(database, configuration);
    authHandlers.set(database, handler);
  }
  return handler;
}

const oidcRegistrationHeader = 'x-instructor-oidc-registration';

const oidcRegistrationContextPlugin: BetterAuthPlugin = {
  id: 'oidc-registration-context',
  hooks: {
    before: [
      {
        matcher: (context: { path?: string }) => context.path === '/sign-in/social',
        handler: createAuthMiddleware(async (context) => {
          const registration = context.request?.headers.get(oidcRegistrationHeader);
          if (registration) {
            await addOAuthServerContext({
              oidcRegistration: JSON.parse(registration),
            });
          }
        }),
      },
    ],
  },
};

interface OidcRegistration {
  username: string;
  displayName: string;
  bootstrapAuthorized: boolean;
}

export function createAuthHandler(
  database: InstructionDatabase,
  configuration: AuthConfiguration,
): AuthRequestHandler {
  if (!configuration.enabled) {
    return Object.assign(
      async () => new Response(null, { status: 404 }),
      {
        getSession: async () => null,
      },
    );
  }

  if (configuration.secret.length < 32)
    throw new Error('Enabled account authentication requires a secret with at least 32 characters.');
  if (!configuration.baseURL)
    throw new Error('Enabled account authentication requires a configured base URL.');
  if (configuration.emailVerificationRequired && !configuration.verificationEmailSender) {
    throw new Error('Email verification requires a configured verification email sender.');
  }
  const oidcProvidersWithoutEmailVerification = new Set(
    configuration.oidcProviders
      ?.filter(provider => provider.emailVerificationPolicy === 'none')
      .map(provider => provider.providerId),
  );
  const oidcProvidersUsingApplicationEmailVerification = new Set(
    configuration.oidcProviders
      ?.filter(provider => provider.emailVerificationPolicy === 'application')
      .map(provider => provider.providerId),
  );
  if (configuration.oidcProviders?.some(provider => provider.emailVerificationPolicy === 'application')
    && (!configuration.emailVerificationRequired || !configuration.verificationEmailSender)) {
    throw new Error('OIDC application email verification requires a configured verification email sender.');
  }

  const failedVerificationEmailRequests = new Set<string>();
  let verificationRequestSequence = 0;

  const auth = betterAuth({
    appName: 'Instructor',
    baseURL: configuration.baseURL,
    basePath: '/api/auth',
    secret: configuration.secret,
    database: drizzleAdapter(database, {
      provider: 'sqlite',
      schema: {
        user: authUserTable,
        session: authSessionTable,
        account: authAccountTable,
        verification: authVerificationTable,
      },
    }),
    emailAndPassword: {
      enabled: configuration.usernamePasswordEnabled,
      requireEmailVerification: configuration.emailVerificationRequired ?? false,
    },
    emailVerification: configuration.emailVerificationRequired
      ? {
          sendOnSignUp: true,
          sendOnSignIn: true,
          sendVerificationEmail: async ({ user, url }, request) => {
            const pathname = request?.url
              ? new URL(request.url).pathname
              : undefined;
            if (pathname && [...oidcProvidersWithoutEmailVerification].some(
              providerId => pathname.endsWith(`/callback/${providerId}`),
            )) {
              return;
            }

            try {
              let verificationURL = url;
              if (pathname && [...oidcProvidersUsingApplicationEmailVerification].some(
                providerId => pathname.endsWith(`/callback/${providerId}`),
              )) {
                verificationURL = applicationVerificationCallbackURL(url, configuration.baseURL);
              }
              await configuration.verificationEmailSender!(user.email, verificationURL);
            } catch {
              const verificationRequestId = request?.headers.get(verificationRequestIdHeader);
              if (verificationRequestId)
                failedVerificationEmailRequests.add(verificationRequestId);
              throw new Error('Verification email delivery failed.');
            }
          },
        }
      : undefined,
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const state = await getOAuthState();
            const registration = readOidcRegistration(state?.serverContext?.oidcRegistration);
            if (!registration)
              return;

            const usersExist = await hasRegisteredUsers(database);
            if (!usersExist && !registration.bootstrapAuthorized) {
              throw APIError.fromStatus('FORBIDDEN', {
                message: 'First account setup is not available.',
              });
            }
            if (usersExist && !configuration.selfRegistrationEnabled) {
              throw APIError.fromStatus('FORBIDDEN', {
                message: 'Self-registration is disabled.',
              });
            }

            return {
              data: {
                ...user,
                username: registration.username,
                displayUsername: registration.username,
                name: registration.displayName,
              },
            };
          },
        },
      },
    },
    account: {
      accountLinking: {
        disableImplicitLinking: true,
        trustedProviders: (configuration.oidcProviders?.map(provider => provider.providerId) || []),
      },
    },
    plugins: [
      admin({
        adminRoles: ['admin'],
      }),
      ...(configuration.oidcProviders?.length
        ? [oidcRegistrationContextPlugin]
        : []),
      ...(configuration.oidcProviders?.length
        ? [
            genericOAuth({
              config: configuration.oidcProviders.map(provider => ({
                providerId: provider.providerId,
                name: provider.name,
                discoveryUrl: provider.discoveryUrl,
                clientId: provider.clientId,
                clientSecret: provider.clientSecret,
                scopes: [
                  'openid',
                  'profile',
                  'email',
                  ...(provider.scopes ?? []),
                ],
                disableImplicitSignUp: true,
                requireIdTokenVerification: true,
                requireEmailVerification: provider.emailVerificationPolicy !== 'none',
                mapProfileToUser: (profile) => {
                  const emailVerified = profile.emailVerified === true;
                  if (provider.emailVerificationPolicy === 'provider' && !emailVerified) {
                    throw APIError.fromStatus('FORBIDDEN', {
                      message: 'The identity provider must verify the email address.',
                    });
                  }

                  return {
                    emailVerified: provider.emailVerificationPolicy === 'provider' && emailVerified,
                  };
                },
              })),
            }),
          ]
        : []),
      username({ immutableUsername: true }),
    ],
  });
  const registrationPolicyReady = database
    .insert(authSettingsTable)
    .values({
      id: 'instance',
      selfRegistrationEnabled: configuration.selfRegistrationEnabled,
    })
    .onConflictDoUpdate({
      target: authSettingsTable.id,
      set: {
        selfRegistrationEnabled: configuration.selfRegistrationEnabled,
      },
    })
    .run();

  const handler: AuthRequestHandler = Object.assign(async (request: Request) => {
    await registrationPolicyReady;
    const url = new URL(request.url);
    if (url.pathname.endsWith('/sign-up/email')) {
      if (!configuration.usernamePasswordEnabled)
        return new Response(null, { status: 404 });

      const requestBody = await readRegistrationBody(request);
      if (requestBody instanceof Response)
        return requestBody;

      const usersExist = await hasRegisteredUsers(database);

      const bootstrapToken = requestBody.bootstrapToken;
      if (!usersExist) {
        if (!configuration.bootstrapToken || bootstrapToken !== configuration.bootstrapToken)
          return authError('First account setup is not available.', 403);
      } else if (!configuration.selfRegistrationEnabled) {
        return authError('Self-registration is disabled.', 403);
      }

      const verificationRequestId = configuration.emailVerificationRequired
        ? String(++verificationRequestSequence)
        : undefined;
      const response = await auth.handler(withoutBootstrapToken(request, requestBody, verificationRequestId));
      if (verificationRequestId && failedVerificationEmailRequests.delete(verificationRequestId))
        return authError(verificationDeliveryFailureMessage, 502);

      if (response.status === 422 && !usersExist && !configuration.selfRegistrationEnabled) {
        if (await hasRegisteredUsers(database))
          return authError('Self-registration is disabled.', 403);
      }
      return response;
    }

    if (url.pathname.endsWith('/sign-in/social')) {
      const requestBody = await readRegistrationBody(request);
      if (requestBody instanceof Response)
        return requestBody;

      const provider = configuration.oidcProviders?.find(
        configuredProvider => configuredProvider.providerId === requestBody.provider,
      );
      if (provider && requestBody.requestSignUp === true) {
        const usersExist = await hasRegisteredUsers(database);
        if (!usersExist) {
          if (!configuration.bootstrapToken || requestBody.bootstrapToken !== configuration.bootstrapToken)
            return authError('First account setup is not available.', 403);
        } else if (!configuration.selfRegistrationEnabled) {
          return authError('Self-registration is disabled.', 403);
        }

        const registration = parseOidcRegistration(requestBody);
        if (registration instanceof Response)
          return registration;

        return auth.handler(withoutOidcRegistrationDetails(request, requestBody, {
          ...registration,
          bootstrapAuthorized: !usersExist,
        }));
      }

      return auth.handler(withoutOidcRegistrationDetails(request, requestBody));
    }

    const applicationVerificationProvider = [...oidcProvidersUsingApplicationEmailVerification]
      .find(providerId => url.pathname.endsWith(`/callback/${providerId}`));
    if (applicationVerificationProvider) {
      const verificationRequestId = String(++verificationRequestSequence);
      const headers = new Headers(request.headers);
      headers.set(verificationRequestIdHeader, verificationRequestId);
      const response = await auth.handler(new Request(request, { headers }));
      const deliveryFailed = failedVerificationEmailRequests.delete(verificationRequestId);
      const location = response.headers.get('location');
      if (!location)
        return response;

      const callbackURL = new URL(location, request.url);
      if (callbackURL.searchParams.get('error') !== 'email_not_verified')
        return response;

      callbackURL.searchParams.set('verification', deliveryFailed ? 'failed' : 'sent');
      const responseHeaders = new Headers(response.headers);
      responseHeaders.set('location', callbackURL.toString());
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      });
    }

    if ((url.pathname.endsWith('/sign-in/username') || url.pathname.endsWith('/sign-in/email'))
      && !configuration.usernamePasswordEnabled) {
      return new Response(null, { status: 404 });
    }

    if (url.pathname.endsWith('/verify-email')) {
      const callbackURL = url.searchParams.get('callbackURL');
      if (!callbackURL || callbackURL === '/') {
        const origin = new URL(configuration.baseURL).origin;
        url.searchParams.set('callbackURL', `${origin}/verify-email?verified=1`);
        return auth.handler(new Request(url, {
          method: request.method,
          headers: request.headers,
        }));
      }
    }

    return auth.handler(request);
  }, {
    async getSession(headers: Headers) {
      await registrationPolicyReady;
      return auth.api.getSession({ headers });
    },
  });

  return handler;
}

function authError(message: string, status: number): Response {
  return Response.json({ message }, { status });
}

function applicationVerificationCallbackURL(verificationURL: string, baseURL: string): string {
  const verificationLink = new URL(verificationURL);
  const callbackURL = verificationLink.searchParams.get('callbackURL');
  let callbackPath = '';
  if (callbackURL)
    callbackPath = new URL(callbackURL, baseURL).pathname;
  const locale = callbackPath.match(/^\/([a-z]{2}(?:-[a-z]{2})?)(?:\/|$)/i)?.[1];
  let callbackPathname = '/verify-email';
  if (locale)
    callbackPathname = `/${locale}${callbackPathname}`;
  const callback = new URL(callbackPathname, baseURL);
  callback.searchParams.set('verified', '1');
  verificationLink.searchParams.set('callbackURL', callback.toString());
  return verificationLink.toString();
}

async function readRegistrationBody(request: Request): Promise<Record<string, unknown> | Response> {
  if (!request.headers.get('content-type')?.includes('application/json'))
    return authError('Expected a JSON request body.', 400);

  let body: unknown;
  try {
    body = await request.clone().json();
  } catch (error) {
    if (error instanceof SyntaxError)
      return authError('Invalid JSON request body.', 400);
    throw error;
  }

  if (!body || typeof body !== 'object' || Array.isArray(body))
    return authError('Expected a JSON object request body.', 400);

  return body as Record<string, unknown>;
}

function withoutBootstrapToken(
  request: Request,
  body: Record<string, unknown>,
  verificationRequestId?: string,
): Request {
  const { bootstrapToken: _bootstrapToken, ...registration } = body;
  const headers = new Headers(request.headers);
  if (verificationRequestId)
    headers.set(verificationRequestIdHeader, verificationRequestId);

  return new Request(request.url, {
    method: request.method,
    headers,
    body: JSON.stringify(registration),
  });
}

function withoutOidcRegistrationDetails(
  request: Request,
  body: Record<string, unknown>,
  registration?: OidcRegistration,
): Request {
  const {
    bootstrapToken: _bootstrapToken,
    displayName: _displayName,
    username: _username,
    ...authRequestBody
  } = body;
  const headers = new Headers(request.headers);
  headers.delete(oidcRegistrationHeader);
  if (registration)
    headers.set(oidcRegistrationHeader, JSON.stringify(registration));

  return new Request(request.url, {
    method: request.method,
    headers,
    body: JSON.stringify(authRequestBody),
  });
}

function parseOidcRegistration(
  body: Record<string, unknown>,
): Omit<OidcRegistration, 'bootstrapAuthorized'> | Response {
  const username = body.username;
  if (typeof username !== 'string' || !/^\w{3,30}$/.test(username)) {
    return authError('Choose a username containing 3 to 30 letters, numbers, or underscores.', 400);
  }

  const displayName = body.displayName;
  if (typeof displayName !== 'string' || !displayName.trim() || displayName.trim().length > 100)
    return authError('Choose a display name of 1 to 100 characters.', 400);

  return {
    username,
    displayName: displayName.trim(),
  };
}

function readOidcRegistration(value: unknown): OidcRegistration | undefined {
  if (!value || typeof value !== 'object')
    return;

  const registration = value as Partial<OidcRegistration>;
  if (typeof registration.username !== 'string'
    || typeof registration.displayName !== 'string'
    || typeof registration.bootstrapAuthorized !== 'boolean') {
    return;
  }

  return {
    username: registration.username,
    displayName: registration.displayName,
    bootstrapAuthorized: registration.bootstrapAuthorized,
  };
}
