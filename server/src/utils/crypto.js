/**
 * FILE: server/src/utils/crypto.js
 * PURPOSE (plain English): Creates secure digital fingerprints (hashes) for webhook API keys and generates new random API keys when creating lead sources.
 * TECHNICAL NOTES: Uses Node.js built-in crypto module (SHA-256 for deterministic fast API key lookup, randomBytes for key generation).
 */

import crypto from 'node:crypto';

/**
 * Computes a deterministic SHA-256 hex digest for an API key.
 * What: Turns a secret API key string into an irreversible 64-character hex fingerprint.
 * Why: Allows fast database lookup on incoming webhook requests without storing raw API keys in Postgres.
 * Returns: Lowercase 64-character hex string.
 */
export function hashApiKey(rawKey) {
  return crypto.createHash('sha256').update(String(rawKey)).digest('hex');
}

/**
 * Generates a fresh random API key with a readable prefix.
 * What: Produces a random 24-byte hex key prefixed with `lp_live_` plus a short display prefix.
 * Why: Shows users the raw key once upon creation and keeps only the prefix + hash afterward.
 * Returns: Object `{ rawKey, keyHash, keyPrefix }`.
 */
export function generateApiKey() {
  const token = crypto.randomBytes(24).toString('hex');
  const rawKey = `lp_live_${token}`;
  return {
    rawKey,
    keyHash: hashApiKey(rawKey),
    keyPrefix: rawKey.slice(0, 14),
  };
}
