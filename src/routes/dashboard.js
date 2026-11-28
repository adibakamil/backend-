import { Router } from 'express';
import { query } from '../db.js';
import { asyncHandler, success } from '../errors.js';
import { requireAuth } from '../middleware/auth.js';
import { getProfile } from '../services/profile.js';
import { OBSERVATION_SELECT, mapObservation } from '../services/observations.js';
import { QUALITY_SELECT, mapQuality } from '../services/quality.js';

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

/** GET /api/dashboard/operator — OperatorDashboardScreen payload. */
dashboardRouter.get(
  '/operator',
  asyncHandler(async (req, res) => {
    const profile = await getProfile(req.auth.sub);
    const [counts, recent, alerts, notifications] = await Promise.all([
      query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE observed_at >= CURRENT_DATE)::int AS submitted_today,
                COUNT(*) FILTER (WHERE status IN ('SUBMITTED','UNDER_REVIEW'))::int AS pending,
                COUNT(*) FILTER (WHERE status IN ('ACTION_ASSIGNED','RESOLVED'))::int AS reviewed
         FROM operator_observations WHERE user_id = $1`,
        [req.auth.sub]
      ),
      query(`${OBSERVATION_SELECT} WHERE oo.user_id = $1 ORDER BY oo.observed_at DESC NULLS LAST LIMIT 5`, [req.auth.sub]),
      query(`SELECT COUNT(*)::int AS open FROM drift_alerts WHERE status <> 'RESOLVED'`),
      query(`SELECT COUNT(*)::int AS unread FROM notifications WHERE user_id = $1 AND is_read = false`, [req.auth.sub])
    ]);

    return success(res, {
      user: profile,
      activeShift: profile.shiftSchedule || 'Morning Shift (08:00 - 16:00)',
      submittedToday: counts.rows[0].submitted_today,
      totalSubmissions: counts.rows[0].total,
      pending: counts.rows[0].pending,
      reviewed: counts.rows[0].reviewed,
      openAlerts: alerts.rows[0].open,
      unreadNotifications: notifications.rows[0].unread,
      recentObservations: recent.rows.map(mapObservation)
    });
  })
);

/** GET /api/dashboard/inspector — QualityInspectorDashboardScreen payload. */
dashboardRouter.get(
  '/inspector',
  asyncHandler(async (req, res) => {
    const profile = await getProfile(req.auth.sub);
    const [records, batches, summary] = await Promise.all([
      query(`${QUALITY_SELECT} ORDER BY q.inspection_time DESC NULLS LAST LIMIT 5`),
      query(
        `SELECT COUNT(DISTINCT batch_number)::int AS total FROM quality_records WHERE batch_number IS NOT NULL`
      ),
      query(
        `SELECT COALESCE(SUM(total_units), 0)::bigint AS total_units,
                COALESCE(SUM(rejected_units), 0)::bigint AS rejected_units,
                COALESCE(SUM(reworked_units), 0)::bigint AS reworked_units
         FROM quality_records`
      )
    ]);
    const totals = summary.rows[0];
    const totalUnits = Number(totals.total_units) || 0;

    return success(res, {
      user: profile,
      recentQualityRecords: records.rows.map(mapQuality),
      batchCount: batches.rows[0].total,
      metrics: {
        totalUnits,
        rejectedUnits: Number(totals.rejected_units) || 0,
        reworkedUnits: Number(totals.reworked_units) || 0,
        rejectionRate: totalUnits ? Number((Number(totals.rejected_units) / totalUnits).toFixed(4)) : 0
      }
    });
  })
);

/** GET /api/dashboard/summary — generic cross-entity counters for any frontend. */
dashboardRouter.get(
  '/summary',
  asyncHandler(async (_req, res) => {
    const result = await query(
      `SELECT
        (SELECT COUNT(*)::int FROM users) AS users,
        (SELECT COUNT(*)::int FROM organizations) AS plants,
        (SELECT COUNT(*)::int FROM machines) AS machines,
        (SELECT COUNT(*)::int FROM operator_observations) AS observations,
        (SELECT COUNT(*)::int FROM quality_records) AS quality_records,
        (SELECT COUNT(*)::int FROM drift_alerts) AS drift_alerts,
        (SELECT COUNT(*)::int FROM notifications) AS notifications`
    );
    return success(res, result.rows[0]);
  })
);
