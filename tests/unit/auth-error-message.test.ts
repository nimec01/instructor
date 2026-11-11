import { describe, expect, it } from 'vitest';
import { getAuthErrorMessage } from '../../app/lib/auth';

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
