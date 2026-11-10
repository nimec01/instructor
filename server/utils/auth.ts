import type { InstructionDatabase } from '../db/client';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { username } from 'better-auth/plugins';
import { authAccountTable, authSessionTable, authSettingsTable, authUserTable, authVerificationTable } from '../db/schema';
import { hasRegisteredUsers } from './auth-state';

export interface AuthConfiguration {
  enabled: boolean;
  usernamePasswordEnabled: boolean;
  selfRegistrationEnabled: boolean;
  bootstrapToken?: string;
  emailVerificationRequired?: boolean;
  verificationEmailSender?: (email: string, url: string) => Promise<void>;
  baseURL: string;
  secret: string;
}

export interface AuthRequestHandler {
  (request: Request): Promise<Response>;
  getSession: (headers: Headers) => Promise<{ user: { id: string } } | null>;
}

const authHandlers = new WeakMap<InstructionDatabase, AuthRequestHandler>();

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
          sendVerificationEmail: async ({ user, url }) => configuration.verificationEmailSender!(user.email, url),
        }
      : undefined,
    user: {
      additionalFields: {
        role: {
          type: 'string',
          required: false,
          input: false,
          defaultValue: 'user',
        },
      },
    },
    plugins: [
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

      const response = await auth.handler(withoutBootstrapToken(request, requestBody));
      if (response.status === 422 && !usersExist && !configuration.selfRegistrationEnabled) {
        if (await hasRegisteredUsers(database))
          return authError('Self-registration is disabled.', 403);
      }
      return response;
    }

    if ((url.pathname.endsWith('/sign-in/username') || url.pathname.endsWith('/sign-in/email'))
      && !configuration.usernamePasswordEnabled) {
      return new Response(null, { status: 404 });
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

function withoutBootstrapToken(request: Request, body: Record<string, unknown>): Request {
  const { bootstrapToken: _bootstrapToken, ...registration } = body;

  return new Request(request.url, {
    method: request.method,
    headers: request.headers,
    body: JSON.stringify(registration),
  });
}
