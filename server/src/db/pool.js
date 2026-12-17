/**
 * FILE: server/src/db/pool.js
 * PURPOSE (plain English): Creates and manages the shared pool of database connections so every part of the server can talk to PostgreSQL quickly without opening a new connection each time.
 * TECHNICAL NOTES: Wraps pg.Pool with a query helper and a withTransaction helper that automatically commits or rolls back on error.
 */

import pg from 'pg';
import { env } from '../config/env.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: env.databaseUrl,
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

/**
 * Executes a parameterized SQL query against the shared pool.
 * What: Sends SQL text and bound parameters safely to PostgreSQL.
 * Why: Parameterized queries prevent SQL injection and centralize DB access.
 * Returns: A pg QueryResult object containing rows and rowCount.
 */
export async function query(text, params = []) {
  return pool.query(text, params);
}

/**
 * Runs a series of database queries inside a single atomic transaction.
 * What: Acquires a dedicated client, runs BEGIN, invokes callback(client), and COMMITs (or ROLLBACKs on error).
 * Why: Lead creation + activity logging + round-robin cursor updates must succeed or fail together.
 * Returns: Whatever value the callback resolves to.
 */
export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Gracefully closes all pooled PostgreSQL connections.
 * What: Ends active idle connections on shutdown or test teardown.
 * Why: Prevents lingering open handles in Vitest or during server restarts.
 * Returns: Promise resolving when pool shutdown completes.
 */
export async function closePool() {
  await pool.end();
}
