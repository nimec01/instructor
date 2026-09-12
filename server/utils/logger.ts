import pino from 'pino';
import pretty from 'pino-pretty';

let logger: pino.Logger | undefined;

export function getLogger(): pino.Logger {
  if (!logger) {
    logger = pino({
      level: resolveLogLevel(),
    }, import.meta.dev ? pretty() : undefined);
  }

  return logger;
}

function resolveLogLevel(): string {
  const configured = useRuntimeConfig().logLevel;

  if (configured) {
    return configured;
  }

  return import.meta.dev ? 'debug' : 'warn';
}
