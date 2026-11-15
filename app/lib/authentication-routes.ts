export type AuthenticationPage = 'login' | 'register' | 'verify-email';

const authenticationPages: readonly AuthenticationPage[] = [
  'login',
  'register',
  'verify-email',
];

export function getAuthenticationPage(pathname: string): AuthenticationPage | null {
  const segments = pathname.split('/').filter(Boolean);
  const page = segments.at(-1);
  if (segments.length > 2)
    return null;

  return authenticationPages.find(authenticationPage => authenticationPage === page) ?? null;
}

export function getAuthenticationLandingPath(pathname: string): string {
  const segments = pathname.split('/').filter(Boolean);
  return segments.length === 2
    ? `/${segments[0]}/instructions`
    : '/instructions';
}

export function getSafeAuthenticationRedirectPath(value: unknown): string | null {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\'))
    return null;

  try {
    const destination = new URL(value, 'https://instructor.invalid');
    if (destination.origin !== 'https://instructor.invalid')
      return null;
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return null;
  }
}
