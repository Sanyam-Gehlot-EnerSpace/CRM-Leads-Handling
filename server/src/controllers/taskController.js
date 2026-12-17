/**
 * FILE: server/src/controllers/taskController.js
 * PURPOSE (plain English): Express request handlers for `/api/tasks` CRUD and calendar endpoints.
 * TECHNICAL NOTES: Delegates authorization and business rules to `taskService`.
 */

import {
  addTask,
  editTask,
  getCalendarTasks,
  getTasksList,
  removeTask,
} from '../services/taskService.js';

/**
 * Handles `GET /api/tasks`.
 * What: Returns paginated tasks + Today/Upcoming/Overdue/Completed tab counts.
 * Why: Drives the Tasks workspace and lead-scoped task lists.
 * Returns: HTTP 200 JSON payload.
 */
export async function listTasksController(req, res) {
  const data = await getTasksList(req.query, req.user);
  res.json(data);
}

/**
 * Handles `GET /api/tasks/calendar`.
 * What: Returns tasks across the requested calendar date range.
 * Why: Drives the interactive Month/Week follow-up calendar view.
 * Returns: HTTP 200 `{ tasks }`.
 */
export async function calendarTasksController(req, res) {
  const data = await getCalendarTasks(req.query, req.user);
  res.json(data);
}

/**
 * Handles `POST /api/tasks`.
 * What: Creates a new follow-up task and dispatches notifications.
 * Why: Enables creating calls/emails/meetings from TasksPage or LeadDrawer.
 * Returns: HTTP 201 `{ task }`.
 */
export async function createTaskController(req, res) {
  const data = await addTask(req.body, req.user);
  res.status(201).json(data);
}

/**
 * Handles `PATCH /api/tasks/:id`.
 * What: Updates status, due date, assignee, or title on an existing task.
 * Why: Supports completing and rescheduling follow-ups.
 * Returns: HTTP 200 `{ task }`.
 */
export async function updateTaskController(req, res) {
  const data = await editTask(req.params.id, req.body, req.user);
  res.json(data);
}

/**
 * Handles `DELETE /api/tasks/:id`.
 * What: Removes a follow-up task owned by or managed by the caller.
 * Why: Keeps task queues tidy.
 * Returns: HTTP 200 `{ deleted: true, id }`.
 */
export async function deleteTaskController(req, res) {
  const data = await removeTask(req.params.id, req.user);
  res.json(data);
}
