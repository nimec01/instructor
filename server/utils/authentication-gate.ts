const publicAssetPaths = new Set([
  '/favicon.ico',
  '/favicon-16x16.png',
  '/favicon-32x32.png',
  '/apple-touch-icon.png',
  '/logo.png',
  '/robots.txt',
]);

export function isPublicInfrastructurePath(pathname: string): boolean {
  if (pathname === '/api/auth' || pathname.startsWith('/api/auth/'))
    return true;

  if (pathname === '/_nuxt' || pathname.startsWith('/_nuxt/'))
    return true;

  if (pathname === '/_i18n' || pathname.startsWith('/_i18n/'))
    return true;

  if (publicAssetPaths.has(pathname))
    return true;

  return false;
}
