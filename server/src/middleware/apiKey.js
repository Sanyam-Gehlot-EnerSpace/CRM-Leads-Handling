/**
 * FILE: server/src/middleware/apiKey.js
 * PURPOSE (plain English): Checks the secret API key sent by an external website, ad platform, or chatbot so we know which lead channel is sending the data and verify it is allowed.
 * TECHNICAL NOTES: Reads `x-api-key` header, hashes via SHA-256, looks up active source in PostgreSQL, and optionally verifies `:sourceKey` matches `source.key`.
 */

import { AppError } from '../utils/errors.js';
import { hashApiKey } from '../utils/crypto.js';
import { findSourceByApiKeyHash } from '../repositories/sourceRepository.js';

/**
 * Authenticates an incoming capture/webhook request via `x-api-key`.
 * What: Hashes the key, fetches the matching source, checks `is_active`, and validates `:sourceKey` if present.
 * Why: Ensures only authorized channels can push leads and attributes every lead accurately.
 * Returns: Attaches `req.source` and calls `next()`, or forwards 401/403 AppError.
 */
export async function requireApiKey(req, _res, next) {
  try {
    const rawKey = req.headers['x-api-key'];
    if (!rawKey || typeof rawKey !== 'string' || !rawKey.trim()) {
      throw new AppError('Missing x-api-key header', {
        statusCode: 401,
        code: 'MISSING_API_KEY',
      });
    }

    const source = await findSourceByApiKeyHash(hashApiKey(rawKey.trim()));
    if (!source) {
      throw new AppError('Invalid API key', {
        statusCode: 401,
        code: 'INVALID_API_KEY',
      });
    }

    if (!source.is_active) {
      throw new AppError('This lead source is currently paused', {
        statusCode: 403,
        code: 'SOURCE_INACTIVE',
      });
    }

    const paramKey = req.params?.sourceKey;
    // Allow dedicated /capture/meta and /capture/google endpoints if the source type matches
    if (paramKey && paramKey !== 'meta' && paramKey !== 'google' && source.key !== paramKey) {
      throw new AppError('API key does not match target sourceKey', {
        statusCode: 403,
        code: 'SOURCE_KEY_MISMATCH',
      });
    }

    req.source = source;
    return next();
  } catch (err) {
    return next(err);
  }
}
