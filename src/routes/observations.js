import { Router } from 'express';
import { query } from '../db.js';
import { asyncHandler, badRequest, success } from '../errors.js';
import { requireAuth } from '../middleware/auth.js';
import { config } from '../config.js';
import {
  OBSERVATION_SELECT,
  addEvidence,
  changeStatus,
  createObservation,
  getDriftAlerts,
  getEvidence,
  getTimeline,
  mapObservation,
  requireObservation
} from '../services/observations.js';
import { parseInteger } from '../utils.js';

export const observationsRouter = Router();
observationsRouter.use(requireAuth);

function buildFilters(req) {
  const clauses = ['1 = 1'];
  const params = [];

  const add = (sql, ...values) => {
    let cursor = 0;
    clauses.push(
      sql.replace(/\?/g, () => {
        params.push(values[cursor++]);
        return `$${params.length}`;
      })
    );
  };

  if (String(req.query.mine).toLowerCase() === 'true' && req.auth) {
    add('oo.user_id = ?', req.auth.sub);
  }
  if (req.query.status) {
    const values = String(req.query.status).split(',').map((item) => item.trim().toUpperCase());
    params.push(values);
    clauses.push(`oo.status = ANY($${params.length})`);
  }
  if (req.query.severity) {
    const values = String(req.query.severity).split(',').map((item) => item.trim().toUpperCase());
    params.push(values);
    clauses.push(`oo.severity = ANY($${params.length})`);
  }
  if (req.query.category) {
    add(
      '(c.code ILIKE ? OR c.name ILIKE ? OR oo.observation_type ILIKE ?)',
      req.query.category,
      req.query.category,
      req.query.category
    );
  }
  if (req.query.plant) {
    add('o.name ILIKE ?', req.query.plant);
  }
  if (req.query.machine) {
    add(
      '(m.machine_name ILIKE ? OR m.machine_code ILIKE ? OR oo.machine_display ILIKE ?)',
      req.query.machine,
      req.query.machine,
      req.query.machine
    );
  }
  if (req.query.filter === 'pending') {
    clauses.push("oo.status IN ('SUBMITTED', 'UNDER_REVIEW')");
  } else if (req.query.filter === 'reviewed') {
    clauses.push("oo.status IN ('ACTION_ASSIGNED', 'RESOLVED')");
  }
  if (req.query.from) add('oo.observed_at >= ?', req.query.from);
  if (req.query.to) add('oo.observed_at <= ?', req.query.to);
  if (req.query.search) add('oo.description ILIKE ?', `%${req.query.search}%`);

  return { where: clauses.join(' AND '), params };
}

/** GET /api/observations/summary — dashboard counter and status buckets. */
observationsRouter.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const { where, params } = buildFilters(req);
    const result = await query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE oo.status = 'SUBMITTED')::int AS submitted,
              COUNT(*) FILTER (WHERE oo.status = 'UNDER_REVIEW')::int AS under_review,
              COUNT(*) FILTER (WHERE oo.status = 'ACTION_ASSIGNED')::int AS action_assigned,
              COUNT(*) FILTER (WHERE oo.status = 'RESOLVED')::int AS resolved,
              COUNT(*) FILTER (WHERE oo.observed_at >= CURRENT_DATE)::int AS submitted_today
       FROM operator_observations oo
       LEFT JOIN machines m ON m.id = oo.machine_id
       LEFT JOIN organizations o ON o.id = m.organization_id
       LEFT JOIN observation_categories c ON c.code = oo.category_code
       WHERE ${where}`,
      params
    );
    return success(res, result.rows[0]);
  })
);

/** GET /api/observations — list in the frontend Observation shape. */
observationsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { where, params } = buildFilters(req);
    const limit = Math.min(Math.max(parseInteger(req.query.limit, 50), 1), config.maxPageSize);
    const offset = Math.max(parseInteger(req.query.offset, 0), 0);
    const sort = req.query.sort === 'oldest' ? 'oo.observed_at ASC' : 'oo.observed_at DESC NULLS LAST';

    params.push(limit);
    const limitIndex = `$${params.length}`;
    params.push(offset);
    const offsetIndex = `$${params.length}`;

    const result = await query(
      `${OBSERVATION_SELECT} WHERE ${where} ORDER BY ${sort} LIMIT ${limitIndex} OFFSET ${offsetIndex}`,
      params
    );
    const count = await query(
      `SELECT COUNT(*)::int AS total FROM operator_observations oo
       LEFT JOIN machines m ON m.id = oo.machine_id
       LEFT JOIN organizations o ON o.id = m.organization_id
       LEFT JOIN observation_categories c ON c.code = oo.category_code
       WHERE ${where}`,
      params.slice(0, params.length - 2)
    );
    return success(
      res,
      result.rows.map(mapObservation),
      { total: count.rows[0]?.total ?? 0, limit, offset }
    );
  })
);

/** POST /api/observations — create from the 4-step wizard. */
observationsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const observation = await createObservation(req.body, req.auth.sub);
    return success(res, observation, { created: true }, 201);
  })
);

/** GET /api/observations/:id — full detail screen payload. */
observationsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const row = await requireObservation(req.params.id);
    const [timeline, evidence, driftAlerts] = await Promise.all([
      getTimeline(row.id),
      getEvidence(row.id),
      getDriftAlerts(row.id)
    ]);
    return success(res, { ...mapObservation(row), timeline, evidence, driftAlerts });
  })
);

observationsRouter.get(
  '/:id/timeline',
  asyncHandler(async (req, res) => {
    const row = await requireObservation(req.params.id);
    return success(res, await getTimeline(row.id));
  })
);

observationsRouter.get(
  '/:id/evidence',
  asyncHandler(async (req, res) => {
    const row = await requireObservation(req.params.id);
    return success(res, await getEvidence(row.id));
  })
);

observationsRouter.post(
  '/:id/evidence',
  asyncHandler(async (req, res) => {
    const item = await addEvidence(req.params.id, req.body, req.auth.sub);
    return success(res, item, { created: true }, 201);
  })
);

observationsRouter.get(
  '/:id/drift-alerts',
  asyncHandler(async (req, res) => {
    const row = await requireObservation(req.params.id);
    return success(res, await getDriftAlerts(row.id));
  })
);

/** PATCH /api/observations/:id/status — workflow stepper. */
observationsRouter.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    if (!req.body?.status) throw badRequest('status is required');
    return success(res, await changeStatus(req.params.id, req.body.status, req.body.note, req.auth.sub));
  })
);

/** DELETE is intentionally omitted: audit records should not be erased by clients. */
