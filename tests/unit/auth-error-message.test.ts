import { describe, expect, it } from 'vitest';
import { getAuthErrorMessage, getOidcVerificationMessage } from '../../app/lib/auth';

const safeDeliveryMessage = 'We could not send your verification email. Try signing in to request another email.';
const fetchDataError = {
  message: '[POST] request failed with status 502',
  data: { message: safeDeliveryMessage },
};
const responseDataError = {
  message: '[POST] request failed with status 502',
  response: {
    _data: {
      message: safeDeliveryMessage,
    },
  },
};

describe('auth error messages', () => {
  it('localizes OIDC verification outcomes without claiming failed delivery succeeded', () => {
    const localizedMessages = {
      'auth.oidcVerificationSent': 'localized sent guidance',
      'auth.oidcVerificationFailed': 'localized retry guidance',
    };
    const translate = (key: keyof typeof localizedMessages) => localizedMessages[key];

    expect(getOidcVerificationMessage('sent', translate)).toBe('localized sent guidance');
    expect(getOidcVerificationMessage('failed', translate)).toBe('localized retry guidance');
    expect(getOidcVerificationMessage('other', translate)).toBeUndefined();
  });

  it('uses the safe message from fetch data', () => {
    expect(getAuthErrorMessage(
      fetchDataError,
      'Authentication failed.',
    )).toBe(safeDeliveryMessage);
  });

  it('uses the safe message from response data', () => {
    expect(getAuthErrorMessage(
      responseDataError,
      'Authentication failed.',
    )).toBe(safeDeliveryMessage);
  });
});
