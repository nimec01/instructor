import { getRequestUserId } from '../utils/repository';

const publicAssetPaths = new Set([
  '/favicon.ico',
  '/favicon-16x16.png',
  '/favicon-32x32.png',
  '/apple-touch-icon.png',
]);

export default defineEventHandler(async (event) => {
  const configuration = useRuntimeConfig(event).auth;
  if (!configuration.required)
    return;

  const pathname = getRequestURL(event).pathname;
  if (isAuthenticationPath(pathname))
    return;

  if (await getRequestUserId(event))
    return;

  if (pathname === '/api' || pathname.startsWith('/api/')) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Authentication required',
    });
  }

  return sendRedirect(event, '/login', 302);
});

function isAuthenticationPath(pathname: string): boolean {
  if (pathname === '/api/auth' || pathname.startsWith('/api/auth/'))
    return true;

  if (pathname === '/_nuxt' || pathname.startsWith('/_nuxt/'))
    return true;

  if (publicAssetPaths.has(pathname))
    return true;

  const segments = pathname.split('/').filter(Boolean);
  return segments.length <= 2 && ['login', 'register'].includes(segments.at(-1) ?? '');
}
