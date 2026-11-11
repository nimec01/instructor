export default defineNuxtRouteMiddleware(async (to) => {
  const segments = to.path.split('/').filter(Boolean);
  if (segments.length <= 2 && ['login', 'register', 'verify-email'].includes(segments.at(-1) ?? ''))
    return;

  const { data: authConfig, error: authConfigError } = await useFetch<{ required: boolean }>('/api/auth/config', {
    key: 'auth-config',
  });
  if (authConfigError.value)
    throw authConfigError.value;
  if (!authConfig.value)
    throw new Error('Authentication configuration is unavailable.');
  if (!authConfig.value.required)
    return;

  const { data: session, error: sessionError } = await useFetch<{ user: { id: string } } | null>('/api/auth/get-session', {
    key: 'auth-session',
  });
  if (sessionError.value)
    throw sessionError.value;
  if (session.value?.user)
    return;

  const localePath = useLocalePath();
  return navigateTo(localePath('/login'));
});
