import { getAuthenticationPage } from '~/lib/authentication-routes';

export default defineNuxtRouteMiddleware(async (to) => {
  const authenticationPage = getAuthenticationPage(to.path);

  const { data: authConfig, error: authConfigError } = await useFetch<{
    enabled: boolean;
    required: boolean;
  }>('/api/auth/config', {
    key: 'auth-config',
  });
  if (authConfigError.value)
    throw authConfigError.value;
  if (!authConfig.value)
    throw new Error('Authentication configuration is unavailable.');

  const localePath = useLocalePath();
  if (!authConfig.value.enabled) {
    if (authenticationPage)
      return navigateTo(localePath('/instructions'));
    return;
  }

  if (authenticationPage === 'verify-email')
    return;

  if (authenticationPage === 'login' || authenticationPage === 'register') {
    const { data: session, error: sessionError } = await useFetch<{ user: { id: string } } | null>('/api/auth/get-session', {
      key: 'auth-session',
    });
    if (sessionError.value)
      throw sessionError.value;
    if (session.value?.user)
      return navigateTo(localePath('/instructions'));
    return;
  }

  if (!authConfig.value.required)
    return;

  const { data: session, error: sessionError } = await useFetch<{ user: { id: string } } | null>('/api/auth/get-session', {
    key: 'auth-session',
  });
  if (sessionError.value)
    throw sessionError.value;
  if (session.value?.user)
    return;

  return navigateTo(localePath('/login'));
});
