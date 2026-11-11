import { describe, expect, it, vi } from 'vitest';
import { warnIfFirstAccountSetupUnavailable } from '../../server/utils/auth-setup-warning';

describe('first-account setup warning', () => {
  it('warns with actionable guidance only when auth is enabled, no users exist, and the bootstrap token is missing', () => {
    const logger = {
      warn: vi.fn(),
    };

    warnIfFirstAccountSetupUnavailable({
      enabled: true,
    }, false, logger);

    expect(logger.warn).toHaveBeenCalledOnce();
    expect(logger.warn.mock.calls[0]?.[1]).toContain('NUXT_AUTH_BOOTSTRAP_TOKEN');
    expect(logger.warn.mock.calls[0]?.[1]).toContain('private');
  });

  it.each([
    {
      name: 'authentication is disabled',
      configuration: { enabled: false },
      hasRegisteredUsers: false,
    },
    {
      name: 'a user already exists',
      configuration: { enabled: true },
      hasRegisteredUsers: true,
    },
    {
      name: 'a bootstrap token is configured',
      configuration: { enabled: true, bootstrapToken: 'private-test-token' },
      hasRegisteredUsers: false,
    },
  ])('does not warn when $name', ({ configuration, hasRegisteredUsers }) => {
    const logger = {
      warn: vi.fn(),
    };

    warnIfFirstAccountSetupUnavailable(configuration, hasRegisteredUsers, logger);

    expect(logger.warn).not.toHaveBeenCalled();
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('private-test-token');
  });
});
