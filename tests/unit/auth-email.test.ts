import { createTransport } from 'nodemailer';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  verifySMTPConfiguration,
  verifySMTPForAuthentication,
} from '../../server/utils/auth-email';

const { verify } = vi.hoisted(() => ({
  verify: vi.fn(),
}));

vi.mock('nodemailer', () => ({
  createTransport: vi.fn(() => ({ verify })),
}));

const smtpConfiguration = {
  host: 'smtp.example.test',
  port: 587,
  secure: false,
  username: 'mail-user',
  password: 'private-mail-password',
  from: 'noreply@example.test',
};

describe('smtp configuration verification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('authenticates with the configured SMTP credentials', async () => {
    verify.mockResolvedValue(undefined);

    await verifySMTPConfiguration(smtpConfiguration);

    expect(createTransport).toHaveBeenCalledWith({
      host: smtpConfiguration.host,
      port: smtpConfiguration.port,
      secure: smtpConfiguration.secure,
      auth: {
        user: smtpConfiguration.username,
        pass: smtpConfiguration.password,
      },
    });
    expect(verify).toHaveBeenCalledOnce();
  });

  it('fails with actionable guidance without exposing SMTP credentials', async () => {
    verify.mockRejectedValue(new Error(`Invalid login: ${smtpConfiguration.password}`));
    const error = await verifySMTPConfiguration(smtpConfiguration).then(
      () => undefined,
      error => error,
    );

    if (!(error instanceof Error))
      throw new Error('Expected SMTP verification to fail.');
    expect(error.message).toBe('SMTP verification failed. Check the host, port, credentials, and TLS settings.');
    expect(error.message).not.toContain(smtpConfiguration.password);
  });

  it('rejects missing SMTP host or sender configuration without connecting', async () => {
    await expect(verifySMTPConfiguration({
      ...smtpConfiguration,
      host: '',
    })).rejects.toThrow('Email verification requires SMTP host and sender address configuration.');

    expect(createTransport).not.toHaveBeenCalled();
  });

  it('rejects partial SMTP credentials without connecting', async () => {
    await expect(verifySMTPConfiguration({
      ...smtpConfiguration,
      password: '',
    })).rejects.toThrow('SMTP username and password must be configured together.');

    expect(createTransport).not.toHaveBeenCalled();
  });

  it('verifies SMTP only when authentication and email verification are enabled', async () => {
    await verifySMTPForAuthentication({
      enabled: false,
      emailVerificationRequired: true,
      smtp: smtpConfiguration,
    });
    await verifySMTPForAuthentication({
      enabled: true,
      emailVerificationRequired: false,
      smtp: smtpConfiguration,
    });

    expect(createTransport).not.toHaveBeenCalled();

    verify.mockResolvedValue(undefined);
    await verifySMTPForAuthentication({
      enabled: true,
      emailVerificationRequired: true,
      smtp: smtpConfiguration,
    });

    expect(verify).toHaveBeenCalledOnce();
  });
});
