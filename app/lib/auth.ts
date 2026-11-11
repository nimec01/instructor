function isMessageObject(value: unknown): value is { message: string } {
  return typeof value === 'object'
    && value !== null
    && 'message' in value
    && typeof value.message === 'string';
}

function getResponseMessage(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null)
    return undefined;

  if ('data' in error && isMessageObject(error.data))
    return error.data.message;

  if ('response' in error && typeof error.response === 'object' && error.response !== null
    && '_data' in error.response && isMessageObject(error.response._data)) {
    return error.response._data.message;
  }

  return undefined;
}

type OidcVerificationMessageKey = 'auth.oidcVerificationSent' | 'auth.oidcVerificationFailed';
type SignInErrorMessageKey = 'auth.signInFailed' | 'auth.signInUnavailable';

function getResponseStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null)
    return undefined;

  if ('statusCode' in error && typeof error.statusCode === 'number')
    return error.statusCode;
  if ('status' in error && typeof error.status === 'number')
    return error.status;
  if ('response' in error && typeof error.response === 'object' && error.response !== null
    && 'status' in error.response && typeof error.response.status === 'number') {
    return error.response.status;
  }

  return undefined;
}

export function getSignInErrorMessage(
  error: unknown,
  translate: (key: SignInErrorMessageKey) => string,
): string {
  const status = getResponseStatus(error);
  return status === undefined || status >= 500
    ? translate('auth.signInUnavailable')
    : translate('auth.signInFailed');
}

export function getOidcVerificationMessage(
  outcome: unknown,
  translate: (key: OidcVerificationMessageKey) => string,
): string | undefined {
  if (outcome === 'sent')
    return translate('auth.oidcVerificationSent');
  if (outcome === 'failed')
    return translate('auth.oidcVerificationFailed');
  return undefined;
}

export function getAuthErrorMessage(error: unknown, fallback: string): string {
  const responseMessage = getResponseMessage(error);
  if (responseMessage)
    return responseMessage;

  return error instanceof Error
    ? error.message
    : fallback;
}
