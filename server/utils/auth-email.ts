import { createTransport } from 'nodemailer';

export interface SMTPConfiguration {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  from: string;
}

export function createVerificationEmailSender(configuration: SMTPConfiguration) {
  if (!configuration.host || !configuration.from) {
    throw new Error('Email verification requires SMTP host and sender address configuration.');
  }

  const transport = createTransport({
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

  return async (email: string, url: string): Promise<void> => {
    await transport.sendMail({
      from: configuration.from,
      to: email,
      subject: 'Verify your Instructor account',
      text: `Verify your email address by opening this link:\n\n${url}`,
    });
  };
}
