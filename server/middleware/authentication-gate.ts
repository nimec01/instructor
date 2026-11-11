import { getAuthenticationLandingPath, getAuthenticationPage } from '~/lib/authentication-routes';
import { getRequestUserId } from '../utils/repository';

const publicAssetPaths = new Set([
  '/favicon.ico',
  '/favicon-16x16.png',
  '/favicon-32x32.png',
  '/apple-touch-icon.png',
]);

export default defineEventHandler(async (event) => {
  const configuration = useRuntimeConfig(event).auth;
  const pathname = getRequestURL(event).pathname;
  const authenticationPage = getAuthenticationPage(pathname);
  if (!configuration.enabled) {
    if (authenticationPage)
      return sendRedirect(event, getAuthenticationLandingPath(pathname), 302);
    return;
  }

  if (authenticationPage === 'verify-email')
    return;

  if (authenticationPage === 'login' || authenticationPage === 'register') {
    if (await getRequestUserId(event))
      return sendRedirect(event, getAuthenticationLandingPath(pathname), 302);
    return;
  }

  if (!configuration.required)
    return;

  if (isPublicInfrastructurePath(pathname))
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

function isPublicInfrastructurePath(pathname: string): boolean {
  if (pathname === '/api/auth' || pathname.startsWith('/api/auth/'))
    return true;

  if (pathname === '/_nuxt' || pathname.startsWith('/_nuxt/'))
    return true;

  if (publicAssetPaths.has(pathname))
    return true;

  return false;
}
