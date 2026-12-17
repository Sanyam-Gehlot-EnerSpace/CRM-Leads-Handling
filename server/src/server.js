/**
 * FILE: server/src/server.js
 * PURPOSE (plain English): Starts the backend server and tells it which port to listen on for incoming requests.
 * TECHNICAL NOTES: Entry point referenced by package.json scripts. Reads port from `env.port` (default 4000) and logs startup via Pino.
 */

import app from './app.js';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';

/**
 * Starts the HTTP listener for the Express application.
 * What: Binds the Express app to the configured TCP port.
 * Why: Keeps server startup separate from app configuration so tests can import app.js without binding ports.
 * Returns: The active Node.js http.Server instance.
 */
const server = app.listen(env.port, () => {
  logger.info({ port: env.port }, `Lead Platform API listening on http://localhost:${env.port}`);
});

export default server;
