/**
 * FILE: server/src/routes/taskRoutes.js
 * PURPOSE (plain English): Maps `/api/tasks` endpoints for managing follow-up tasks and loading calendar schedules with Zod validation and RBAC.
 * TECHNICAL NOTES: Accessible to authenticated roles having `TASKS_MANAGE_OWN` or `TASKS_READ_ALL`.
 */

import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  calendarTasksController,
  createTaskController,
  deleteTaskController,
  listTasksController,
  updateTaskController,
} from '../controllers/taskController.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/errors.js';
import { uuidParamSchema } from '../validators/leadValidator.js';
import {
  calendarQuerySchema,
  taskCreateSchema,
  taskQuerySchema,
  taskUpdateSchema,
} from '../validators/taskValidator.js';

const router = Router();
const canUseTasks = requirePermission([
  PERMISSIONS.TASKS_READ_ALL,
  PERMISSIONS.TASKS_MANAGE_OWN,
]);

router.use(authenticate, canUseTasks);

router.get('/', validate({ query: taskQuerySchema }), asyncHandler(listTasksController));
router.get('/calendar', validate({ query: calendarQuerySchema }), asyncHandler(calendarTasksController));
router.post('/', validate({ body: taskCreateSchema }), asyncHandler(createTaskController));
router.patch(
  '/:id',
  validate({ params: uuidParamSchema, body: taskUpdateSchema }),
  asyncHandler(updateTaskController)
);
router.delete('/:id', validate({ params: uuidParamSchema }), asyncHandler(deleteTaskController));

export default router;
