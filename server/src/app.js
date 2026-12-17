/**
 * FILE: server/src/app.js
 * PURPOSE (plain English): Builds and wires up the backend web server (security headers, CORS, request logging, rate limiting, API routes, and error handling) without starting the TCP port yet.
 * TECHNICAL NOTES: Exports an Express application instance so both server.js and Supertest integration tests share the exact same middleware pipeline.
 */

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import sourceRoutes from './routes/sourceRoutes.js';
import captureRoutes from './routes/captureRoutes.js';
import importRoutes from './routes/importRoutes.js';
import leadRoutes from './routes/leadRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import auditRoutes from './routes/auditRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import { tagsRouter, viewsRouter } from './routes/tagViewRoutes.js';
import duplicateRoutes from './routes/duplicateRoutes.js';
import templateRoutes from './routes/templateRoutes.js';
import goalRoutes from './routes/goalRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import webhookRoutes from './routes/webhookRoutes.js';
import { authenticate } from './middleware/auth.js';
import { sseStreamHandler } from './realtime/sseHub.js';
import './services/notificationService.js';

const app = express();

// Apply standard security HTTP headers
app.use(helmet());

// Allow configured frontend origins to call this API
app.use(
  cors({
    origin: env.corsOrigins,
    credentials: true,
  })
);

// Parse incoming JSON and URL-encoded form bodies up to 1MB
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Attach structured HTTP request logging (silent in Vitest via logger config)
app.use(pinoHttp({ logger }));

// Apply baseline API rate limit
app.use('/api', apiRateLimiter);

/**
 * Health check route handler.
 * What: Responds with a simple status object confirming the API process is alive.
 * Why: Used by Docker, monitoring tools, and setup verification.
 * Returns: HTTP 200 JSON payload.
 */
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'lead-platform-api',
    timestamp: new Date().toISOString(),
  });
});

// Resource routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/sources', sourceRoutes);
app.use('/api/capture', captureRoutes);
app.use('/api/import', importRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/audit-logs', auditRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/tags', tagsRouter);
app.use('/api/views', viewsRouter);
app.use('/api/duplicates', duplicateRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/goals', goalRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/webhooks', webhookRoutes);
app.get('/api/stream', authenticate, sseStreamHandler);

// 404 & unified error handler
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
