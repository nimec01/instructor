import { createTransport } from 'nodemailer';

export interface SMTPConfiguration {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  from: string;
}

function createSMTPTransport(configuration: SMTPConfiguration) {
  if (!configuration.host || !configuration.from) {
    throw new Error('Email verification requires SMTP host and sender address configuration.');
  }
  if (Boolean(configuration.username) !== Boolean(configuration.password)) {
    throw new Error('SMTP username and password must be configured together.');
  }

  return createTransport({
    host: configuration.host,
    port: configuration.port,
    secure: configuration.secure,
    auth: configuration.username && configuration.password
      ? {
          user: configuration.username,
          pass: configuration.password,
        }
      : undefined,
  });
}

export async function verifySMTPConfiguration(configuration: SMTPConfiguration): Promise<void> {
  const transport = createSMTPTransport(configuration);

  try {
    await transport.verify();
  } catch {
    throw new Error('SMTP verification failed. Check the host, port, credentials, and TLS settings.');
  }
}

export async function verifySMTPForAuthentication(configuration: {
  enabled: boolean;
  emailVerificationRequired: boolean;
  smtp: SMTPConfiguration;
}): Promise<void> {
  if (!configuration.enabled || !configuration.emailVerificationRequired)
    return;

  await verifySMTPConfiguration(configuration.smtp);
}

export function createVerificationEmailSender(configuration: SMTPConfiguration) {
  const transport = createSMTPTransport(configuration);

  return async (email: string, url: string): Promise<void> => {
    await transport.sendMail({
      from: configuration.from,
      to: email,
      subject: 'Verify your Instructor account',
      text: `Verify your email address by opening this link:\n\n${url}`,
    });
  };
}
