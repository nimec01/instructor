import { getAuthenticationLandingPath, getAuthenticationPage } from '~/lib/authentication-routes';
import { isPublicInfrastructurePath } from '../utils/authentication-gate';
import { getRequestUserId } from '../utils/repository';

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
