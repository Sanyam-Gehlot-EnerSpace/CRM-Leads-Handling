/**
 * FILE: server/src/routes/templateRoutes.js
 * PURPOSE (plain English): Maps `/api/templates` CRUD endpoints and the lead outreach controller (`POST /api/leads/:id/outreach`) with RBAC and Zod validation.
 * TECHNICAL NOTES: Template viewing is available to all signed-in reps; creating/editing/deleting templates is restricted via `PERMISSIONS.TEMPLATES_MANAGE`.
 */

import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '../config/permissions.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createMessageTemplate,
  deleteMessageTemplate,
  listMessageTemplates,
  sendLeadOutreach,
  updateMessageTemplate,
} from '../services/templateService.js';
import { asyncHandler } from '../utils/errors.js';
import { uuidParamSchema } from '../validators/leadValidator.js';

const router = Router();
router.use(authenticate);

const templateCreateSchema = z.object({
  name: z.string().trim().min(2, 'Template name must be at least 2 characters').max(120),
  channel: z.enum(['email', 'whatsapp', 'sms']).default('email'),
  subject: z.string().trim().max(200).nullable().optional(),
  body: z.string().trim().min(2, 'Template body is required').max(4000),
});

const templateUpdateSchema = templateCreateSchema
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one field to update',
  });

export const leadOutreachSchema = z
  .object({
    template_id: z.string().uuid().optional(),
    channel: z.enum(['email', 'whatsapp', 'sms']).optional(),
    subject: z.string().trim().max(200).nullable().optional(),
    body: z.string().trim().max(4000).optional(),
  })
  .refine((obj) => obj.template_id || (obj.body && obj.body.length > 0), {
    message: 'Provide a template_id or message body',
  });

router.get(
  '/',
  requirePermission(PERMISSIONS.TEMPLATES_READ),
  asyncHandler(async (_req, res) => {
    res.json(await listMessageTemplates());
  })
);

router.post(
  '/',
  requirePermission(PERMISSIONS.TEMPLATES_MANAGE),
  validate({ body: templateCreateSchema }),
  asyncHandler(async (req, res) => {
    const result = await createMessageTemplate(req.body, req.user);
    res.status(201).json(result);
  })
);

router.patch(
  '/:id',
  requirePermission(PERMISSIONS.TEMPLATES_MANAGE),
  validate({ params: uuidParamSchema, body: templateUpdateSchema }),
  asyncHandler(async (req, res) => {
    res.json(await updateMessageTemplate(req.params.id, req.body));
  })
);

router.delete(
  '/:id',
  requirePermission(PERMISSIONS.TEMPLATES_MANAGE),
  validate({ params: uuidParamSchema }),
  asyncHandler(async (req, res) => {
    res.json(await deleteMessageTemplate(req.params.id));
  })
);

/**
 * Handles `POST /api/leads/:id/outreach`.
 * What: Sends and logs personalized outreach from `LeadDrawer`.
 * Why: Automates variable substitution, SLA first-contact timestamping, and audit logging.
 * Returns: HTTP 200 `{ delivery, lead, activity }`.
 */
export async function sendLeadOutreachController(req, res) {
  res.json(await sendLeadOutreach(req.params.id, req.body, req.user));
}

export default router;
