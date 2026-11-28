import { Router } from 'express';
import { query } from '../db.js';
import { asyncHandler, success } from '../errors.js';
import { requireAuth } from '../middleware/auth.js';

export const alertsRouter = Router();
alertsRouter.use(requireAuth);

/** GET /api/drift-alerts — correlated sensor/quality observation alerts. */
alertsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const clauses = ['1 = 1'];
    const params = [];
    if (req.query.observationId) {
      params.push(req.query.observationId);
      clauses.push(`(d.observation_id::text = $${params.length} OR oo.display_id = $${params.length})`);
    }
    if (req.query.machineId) {
      params.push(req.query.machineId);
      clauses.push(`d.machine_id::text = $${params.length}`);
    }
    if (req.query.status) {
      params.push(String(req.query.status).toUpperCase());
      clauses.push(`d.status = $${params.length}`);
    }
    if (req.query.severity) {
      params.push(String(req.query.severity).toUpperCase());
      clauses.push(`d.severity = $${params.length}`);
    }
    const result = await query(
      `SELECT d.id, d.drift_type, d.risk_score, d.severity, d.explanation,
              d.detected_at, d.status, d.observation_id, oo.display_id AS observation_display_id,
              m.machine_name, m.machine_code
       FROM drift_alerts d
       LEFT JOIN machines m ON m.id = d.machine_id
       LEFT JOIN operator_observations oo ON oo.id = d.observation_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY d.detected_at DESC NULLS LAST LIMIT 100`,
      params
    );
    return success(res, result.rows);
  })
);

alertsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const result = await query(
      `SELECT d.*, m.machine_name, oo.display_id AS observation_display_id
       FROM drift_alerts d
       LEFT JOIN machines m ON m.id = d.machine_id
       LEFT JOIN operator_observations oo ON oo.id = d.observation_id
       WHERE d.id::text = $1 LIMIT 1`,
      [req.params.id]
    );
    if (!result.rows.length) return success(res, null);
    const evidence = await query(
      `SELECT evidence_type, measured_value, baseline_value, deviation, description
       FROM alert_evidence WHERE alert_id = $1`,
      [req.params.id]
    );
    return success(res, { ...result.rows[0], signals: evidence.rows });
  })
);

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const result = await query(
      `SELECT id, title, message, is_read, created_at FROM notifications
       WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [req.auth.sub]
    );
    return success(res, result.rows);
  })
);

notificationsRouter.patch(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const result = await query(
      `UPDATE notifications SET is_read = true WHERE id::text = $1 AND user_id = $2 RETURNING *`,
      [req.params.id, req.auth.sub]
    );
    return success(res, result.rows[0] || null);
  })
);
