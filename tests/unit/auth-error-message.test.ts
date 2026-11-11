import { describe, expect, it } from 'vitest';
import { getAuthErrorMessage, getOidcVerificationMessage, getSignInErrorMessage } from '../../app/lib/auth';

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
  it('uses localized account-neutral guidance for rejected credentials', () => {
    const localizedMessages = {
      'auth.signInFailed': 'localized sign-in guidance',
      'auth.signInUnavailable': 'localized unavailable guidance',
    };
    const translate = (key: keyof typeof localizedMessages) => localizedMessages[key];

    expect(getSignInErrorMessage({
      statusCode: 401,
      data: { message: 'No account exists for this username.' },
    }, translate)).toBe('localized sign-in guidance');
  });

  it('hides server details and gives retry guidance when authentication is unavailable', () => {
    const localizedMessages = {
      'auth.signInFailed': 'localized sign-in guidance',
      'auth.signInUnavailable': 'localized unavailable guidance',
    };
    const translate = (key: keyof typeof localizedMessages) => localizedMessages[key];

    expect(getSignInErrorMessage({
      response: {
        status: 503,
        _data: { message: 'OIDC_SECRET=private-value' },
      },
    }, translate)).toBe('localized unavailable guidance');
    expect(getSignInErrorMessage(new Error('Network connection failed'), translate))
      .toBe('localized unavailable guidance');
  });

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
