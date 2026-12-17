/**
 * FILE: server/src/utils/logger.js
 * PURPOSE (plain English): Creates a structured log writer so server events and errors are recorded cleanly with timestamps and severity levels.
 * TECHNICAL NOTES: Uses Pino. Silences noisy output when NODE_ENV === 'test' unless LOG_LEVEL is overridden.
 */

import pino from 'pino';
import { env } from '../config/env.js';

export const logger = pino({
  level: env.nodeEnv === 'test' ? 'silent' : env.logLevel,
  redact: {
    paths: ['req.headers.authorization', 'req.headers["x-api-key"]', 'password', 'password_hash'],
    censor: '[REDACTED]',
  },
});
