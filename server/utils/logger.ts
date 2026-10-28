import pino from 'pino';
import pretty from 'pino-pretty';

let logger: pino.Logger | undefined;
let migrationLogger: pino.Logger | undefined;

export function getLogger(): pino.Logger {
  if (!logger) {
    logger = pino({
      level: resolveLogLevel(import.meta.dev
        ? 'debug'
        : 'warn'),
    }, import.meta.dev
      ? pretty()
      : undefined);
  }

  return logger;
}

/**
 * Logger for database migration operations. Defaults to `info` so that
 * migration progress is visible even in production builds, where the request
 * logger defaults to `warn`.
 */
export function getMigrationLogger(): pino.Logger {
  if (!migrationLogger) {
    migrationLogger = getLogger().child(
      { operation: 'migrations' },
      {
        level: resolveLogLevel('info'),
      },
    );
  }

  return migrationLogger;
}

function resolveLogLevel(fallback: string): string {
  const configured = useRuntimeConfig().logLevel;

  if (configured) {
    return configured;
  }

  return fallback;
}
