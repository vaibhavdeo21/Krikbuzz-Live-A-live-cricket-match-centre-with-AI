import { env } from '../config/env.js';

type LogLevel = 'info' | 'warn' | 'error' | 'debug';

const recentErrors: Array<{ timestamp: string; message: string }> = [];
const MAX_RECENT_ERRORS = 25;

export function getRecentErrors() {
  return [...recentErrors];
}

function formatMessage(level: LogLevel, message: string, meta?: Record<string, unknown>): string {
  const timestamp = new Date().toISOString();
  const payload = meta ? ` ${JSON.stringify(meta)}` : '';
  return `[${timestamp}] [${level.toUpperCase()}] ${message}${payload}`;
}

export const logger = {
  info(message: string, meta?: Record<string, unknown>) {
    console.log(formatMessage('info', message, meta));
  },
  warn(message: string, meta?: Record<string, unknown>) {
    console.warn(formatMessage('warn', message, meta));
  },
  error(message: string, meta?: Record<string, unknown>) {
    const formatted = formatMessage('error', message, meta);
    recentErrors.unshift({ timestamp: new Date().toISOString(), message: formatted });
    if (recentErrors.length > MAX_RECENT_ERRORS) {
      recentErrors.pop();
    }
    console.error(formatted);
  },
  debug(message: string, meta?: Record<string, unknown>) {
    if (env.NODE_ENV !== 'production') {
      console.debug(formatMessage('debug', message, meta));
    }
  },
};
